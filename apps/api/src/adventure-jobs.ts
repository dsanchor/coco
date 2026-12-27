import { randomUUID } from "node:crypto";
import { adventureDraftRequestSchema, type AdventureDraftRequest } from "@coco/contracts";
import { generateAdventure, GenerationError, type DraftDocument } from "./drafts.js";
import { household, type Doc, type Store } from "./store.js";

export type AdventureJob = Doc & {
  principal: string; request: AdventureDraftRequest; status: "queued" | "running" | "succeeded" | "failed";
  createdAt: string; updatedAt: string; attempts: number; leaseOwner?: string; leaseUntil?: number;
  draftId?: string; error?: string;
};
const documentId = (id: string) => `adventure-job:${id}`;
export function jobPublic(job: AdventureJob) {
  return {
    id: job.id.slice("adventure-job:".length), status: job.status,
    ...(job.status === "succeeded" ? { draftId: job.draftId } : {}),
    ...(job.status === "failed" ? { error: job.error } : {}),
  };
}

export class AdventureJobWorker {
  private readonly owner = randomUUID();
  private readonly controller = new AbortController();
  private timer?: NodeJS.Timeout;
  private active?: string;
  private scanning = false;
  private closed = false;
  constructor(private readonly store: Store) {}
  async create(principal: string, request: AdventureDraftRequest) {
    const now = new Date().toISOString();
    const job: AdventureJob = { id: documentId(randomUUID()), type: "adventure-job", householdId: household, principal, request, status: "queued", attempts: 0, createdAt: now, updatedAt: now };
    if (!await this.store.commit([{ kind: "create", doc: job }])) throw new Error("Unable to save generation job");
    // The response does not wait for Azure; the durable document exists first.
    this.wake();
    return jobPublic(job);
  }
  async get(id: string, principal: string) {
    const job = await this.store.get<AdventureJob>(documentId(id));
    this.wake();
    return job?.principal === principal ? jobPublic(job) : null;
  }
  start() {
    this.timer = setInterval(() => this.wake(), 30000);
    this.timer.unref();
    this.wake();
  }
  private wake() {
    if (!this.closed) void this.scan().catch(() => { /* A later heartbeat retries storage outages. */ });
  }
  private async scan() {
    if (this.closed || this.scanning) return;
    this.scanning = true;
    try {
      if (this.active) {
        const job = await this.store.get<AdventureJob>(this.active);
        if (job?.status === "running" && job.leaseOwner === this.owner) {
          await this.store.commit([{ kind: "replace", doc: { ...job, leaseUntil: Date.now() + 90000, updatedAt: new Date().toISOString() }, etag: job._etag! }]);
        }
        return;
      }
      const jobs = (await this.store.list<AdventureJob>("adventure-job"))
        .filter((job) => job.status === "queued" || (job.status === "running" && (job.leaseUntil ?? 0) <= Date.now()))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      for (const job of jobs) {
        if (this.closed) return;
        const existing = await this.store.get<DraftDocument>(`draft:${job.id.slice("adventure-job:".length)}`);
        if (existing) {
          await this.store.commit([{ kind: "replace", doc: { ...job, status: "succeeded", draftId: existing.adventure.id, error: undefined, leaseOwner: undefined, leaseUntil: undefined }, etag: job._etag! }]);
          continue;
        }
        if (job.attempts >= 3) {
          await this.store.commit([{ kind: "replace", doc: { ...job, status: "failed", error: "La generación se interrumpió varias veces. Crea una nueva tarea.", leaseOwner: undefined, leaseUntil: undefined }, etag: job._etag! }]);
          continue;
        }
        const claimed: AdventureJob = { ...job, status: "running", attempts: job.attempts + 1, leaseOwner: this.owner, leaseUntil: Date.now() + 90000, updatedAt: new Date().toISOString() };
        if (this.closed) return;
        if (!await this.store.commit([{ kind: "replace", doc: claimed, etag: job._etag! }])) continue;
        this.active = job.id;
        if (this.closed) { await this.close(); return; }
        void this.run(job.id).catch(() => { /* Lease expiry recovers failed storage writes. */ }).finally(() => {
          this.active = undefined;
          this.wake();
        });
        break;
      }
    } finally { this.scanning = false; }
  }
  private async run(id: string) {
    const source = await this.store.get<AdventureJob>(id);
    if (!source || this.closed) return;
    try {
      const adventure = await generateAdventure(adventureDraftRequestSchema.parse(source.request), this.controller.signal);
      if (this.closed) return;
      const draftId = id.slice("adventure-job:".length);
      const stable = { ...adventure, id: draftId, activities: adventure.activities.map((activity, index) => ({ ...activity, id: `${draftId}-${index + 1}` })) };
      const now = new Date().toISOString();
      const draft: DraftDocument = { id: `draft:${draftId}`, type: "adventure-draft", householdId: household, adventure: stable, status: "pending", createdAt: now };
      for (let attempt = 0; attempt < 5; attempt++) {
        const job = await this.store.get<AdventureJob>(id);
        if (!job || job.status !== "running" || job.leaseOwner !== this.owner || (job.leaseUntil ?? 0) <= Date.now() || this.closed) return;
        if (await this.store.commit([
          { kind: "create", doc: draft },
          { kind: "replace", doc: { ...job, status: "succeeded", draftId, leaseOwner: undefined, leaseUntil: undefined, updatedAt: now }, etag: job._etag! },
        ])) return;
      }
      throw new Error("Job completion conflict");
    } catch (error) {
      if (this.closed) return;
      for (let attempt = 0; attempt < 5; attempt++) {
        const job = await this.store.get<AdventureJob>(id);
        if (!job || job.status !== "running" || job.leaseOwner !== this.owner) return;
        const message = error instanceof GenerationError ? error.message : "No se pudo completar la generación. Crea una nueva tarea.";
        if (await this.store.commit([{ kind: "replace", doc: { ...job, status: "failed", error: message, leaseOwner: undefined, leaseUntil: undefined, updatedAt: new Date().toISOString() }, etag: job._etag! }])) return;
      }
    }
  }
  async close() {
    this.closed = true;
    this.controller.abort();
    if (this.timer) clearInterval(this.timer);
    if (!this.active) return;
    for (let attempt = 0; attempt < 5; attempt++) {
      const job = await this.store.get<AdventureJob>(this.active);
      if (!job || job.status !== "running" || job.leaseOwner !== this.owner) return;
      if (await this.store.commit([{ kind: "replace", doc: { ...job, status: "queued", leaseOwner: undefined, leaseUntil: undefined, updatedAt: new Date().toISOString() }, etag: job._etag! }])) return;
    }
  }
}
