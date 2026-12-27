import { CosmosClient, type Container, type OperationInput } from "@azure/cosmos";
import { DefaultAzureCredential } from "@azure/identity";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export type Doc = { id: string; type: string; householdId: string; _etag?: string; [key: string]: unknown };
export type Change = { kind: "create"; doc: Doc } | { kind: "replace"; doc: Doc; etag: string } | { kind: "delete"; id: string };
export interface Store {
  get<T extends Doc>(id: string): Promise<T | null>;
  list<T extends Doc>(type: string): Promise<T[]>;
  commit(changes: Change[]): Promise<boolean>;
  ready(): Promise<void>;
}
export const household = "family";

function clean(doc: Doc): Doc {
  const { _etag: _ignored, _rid: _rid, _self: _self, _attachments: _attachments, _ts: _ts, ...rest } = doc;
  return rest as Doc;
}

export class CosmosStore implements Store {
  private readonly container: Container;
  constructor(endpoint: string, key?: string) {
    const client = key
      ? new CosmosClient({ endpoint, key })
      : new CosmosClient({ endpoint, aadCredentials: new DefaultAzureCredential() });
    this.container = client.database(process.env.COSMOS_DATABASE ?? "coco").container(process.env.COSMOS_CONTAINER ?? "data");
  }
  async ready() {
    await this.container.items.query("SELECT VALUE c.id FROM c OFFSET 0 LIMIT 1", { partitionKey: household, maxItemCount: 1 }).fetchNext();
  }
  async get<T extends Doc>(id: string): Promise<T | null> {
    try { return (await this.container.item(id, household).read<T>()).resource ?? null; }
    catch (error) { if ((error as { code?: number }).code === 404) return null; throw error; }
  }
  async list<T extends Doc>(type: string): Promise<T[]> {
    const result = await this.container.items.query<T>(
      { query: "SELECT * FROM c WHERE c.type = @type", parameters: [{ name: "@type", value: type }] },
      { partitionKey: household },
    ).fetchAll();
    return result.resources;
  }
  async commit(changes: Change[]): Promise<boolean> {
    const operations: OperationInput[] = changes.map((change) => {
      if (change.kind === "delete") return { operationType: "Delete", id: change.id };
      const resourceBody = JSON.parse(JSON.stringify(clean(change.doc)));
      if (change.kind === "create") return { operationType: "Create", resourceBody };
      return { operationType: "Replace", id: change.doc.id, ifMatch: change.etag, resourceBody };
    });
    try {
      const result = await this.container.items.batch(operations, household);
      return (result.result ?? []).length === operations.length && result.result!.every((item) => item.statusCode >= 200 && item.statusCode < 300);
    } catch (error) {
      if ([409, 412, 424].includes((error as { code?: number }).code ?? 0)) return false;
      throw error;
    }
  }
}

export class LocalFileStore implements Store {
  private queue = Promise.resolve();
  constructor(private readonly path: string) {}
  private async read(): Promise<Doc[]> {
    try { return JSON.parse(await readFile(this.path, "utf8")) as Doc[]; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
  }
  async ready() { await this.read(); }
  async get<T extends Doc>(id: string) { return (await this.read()).find((doc) => doc.id === id) as T | undefined ?? null; }
  async list<T extends Doc>(type: string) { return (await this.read()).filter((doc) => doc.type === type) as T[]; }
  async commit(changes: Change[]): Promise<boolean> {
    let result = false;
    const work = this.queue.then(async () => {
      let docs = await this.read();
      for (const change of changes) {
        const id = change.kind === "delete" ? change.id : change.doc.id;
        const existing = docs.find((doc) => doc.id === id);
        if (change.kind === "create" && existing) return;
        if (change.kind === "replace" && (!existing || existing._etag !== change.etag)) return;
        if (change.kind === "delete" && !existing) return;
        docs = docs.filter((doc) => doc.id !== id);
        if (change.kind !== "delete") docs.push({ ...clean(change.doc), _etag: randomUUID() });
      }
      await mkdir(dirname(this.path), { recursive: true });
      const temp = `${this.path}.${randomUUID()}.tmp`;
      await writeFile(temp, JSON.stringify(docs), { mode: 0o600 });
      await rename(temp, this.path);
      result = true;
    });
    this.queue = work.catch(() => {});
    await work;
    return result;
  }
}

export function createStore(): Store {
  if (process.env.NODE_ENV !== "production" && process.env.LOCAL_DATA_FILE) return new LocalFileStore(process.env.LOCAL_DATA_FILE);
  if (!process.env.COSMOS_ENDPOINT) throw new Error("COSMOS_ENDPOINT is required");
  return new CosmosStore(process.env.COSMOS_ENDPOINT, process.env.COSMOS_KEY);
}
