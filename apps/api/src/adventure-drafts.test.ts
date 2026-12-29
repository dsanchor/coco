import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { iconGallery, type AdventureDraftRequest } from "@coco/contracts";
import { buildApp } from "./app.js";
import { pedagogicalTemplates } from "./drafts.js";
import { LocalFileStore } from "./store.js";
import { household } from "./store.js";
import type { AdventureJob } from "./adventure-jobs.js";

const identity = vi.hoisted(() => ({ getToken: vi.fn(), managed: vi.fn(), local: vi.fn() }));
vi.mock("@azure/identity", () => ({
  ManagedIdentityCredential: class {
    constructor(options: unknown) { identity.managed(options); }
    getToken(...args: unknown[]) { return identity.getToken(...args); }
  },
  DefaultAzureCredential: class {
    constructor(options: unknown) { identity.local(options); }
    getToken(...args: unknown[]) { return identity.getToken(...args); }
  },
}));
const input: AdventureDraftRequest = { educationLevel: 2, subjects: ["mathematics", "reading"], theme: "La montaña de los juegos", perSubject: 5 };
const origin = "http://localhost:5173";
const paths: string[] = [];
const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
function generated(request = input) {
  return {
    title: "La montaña", description: "Explora una montaña con Coco.", icon: iconGallery[0].icon, color: "mint",
    stops: Array.from({ length: request.perSubject + 1 }, (_, index) => ({ name: `Parada ${index + 1}`, icon: iconGallery[index].icon, story: `Coco sigue la pista ${index + 1}.` })),
    activities: [...Array.from({ length: request.perSubject }, (_, round) => request.subjects.map((subject) => ({
      ...pedagogicalTemplates[subject][round % 5], subject, round,
    }))).flat(), { id: "final", type: "multiple_choice", subject: request.subjects[0], round: 100 }].map((slot, index) => ({
      templateId: slot.id, type: slot.type, subject: slot.subject,
      prompt: `Pregunta inequívoca ${index + 1} para ${slot.subject}.`,
      options: ["Primero", "Después", "Al final"],
      answer: slot.type === "ordering" ? ["Primero", "Después", "Al final"] : "Primero",
      explanation: `Solución privada de la pregunta ${index + 1}.`,
      hint: `Piensa en las pistas de la pregunta ${index + 1} y compara cada opción.`,
      ...(slot.type === "math_visual" ? { visual: [iconGallery[0].icon] } : {}),
    })),
  };
}
function provider(output = generated()) {
  vi.stubEnv("AZURE_ADVENTURE_ENDPOINT", "https://coco-test.openai.azure.com");
  vi.stubEnv("AZURE_ADVENTURE_DEPLOYMENT", "model");
  vi.stubEnv("AZURE_ADVENTURE_KEY", "test-key");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("AZURE_ADVENTURE_AUTH_MODE", "api_key");
  vi.stubEnv("AZURE_ADVENTURE_REASONING_EFFORT", "");
  vi.stubEnv("AZURE_ADVENTURE_REASONING_TOKEN_BUDGET", "0");
  const fetchMock = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
    const content = JSON.parse(JSON.parse(init.body as string).messages[1].content);
    const { activities, ...narrative } = output;
    const result = content.slots ? { activities: activities.slice(content.startIndex, content.startIndex + content.slots.length) } : narrative;
    return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(result) } }] }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
async function setup() {
  const path = `.api-drafts-${randomUUID()}/store.json`;
  paths.push(path.split("/")[0]);
  const store = new LocalFileStore(path);
  const app = await buildApp({ store, production: false, pin: "123456", proxySecret: "", allowedPrincipals: [] });
  apps.push(app);
  const unlock = await app.inject({ method: "POST", url: "/api/parent/unlock", headers: { origin }, payload: { pin: "123456" } });
  const headers = { origin, cookie: unlock.headers["set-cookie"]!.toString().split(";")[0] };
  return { app, store, path, headers };
}
async function poll(app: Awaited<ReturnType<typeof buildApp>>, headers: Record<string, string>, id: string) {
  for (let index = 0; index < 100; index++) {
    const reply = await app.inject({ method: "GET", url: `/api/parent/adventure-jobs/${id}`, headers });
    const result = reply.json();
    if (result.status === "succeeded" || result.status === "failed") return result;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("Job did not complete");
}
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  await Promise.all(paths.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  vi.unstubAllGlobals(); vi.unstubAllEnvs();
  identity.getToken.mockReset(); identity.managed.mockReset(); identity.local.mockReset();
});
describe("Generación y publicación parental", () => {
  it("exige sesión parental para generar, listar y publicar; no acepta contenido arbitrario", async () => {
    const fetchMock = provider();
    const { app, headers } = await setup();
    for (const [method, url] of [["POST", "/api/parent/adventure-drafts"], ["GET", "/api/parent/adventure-drafts"], ["POST", `/api/parent/adventure-drafts/${randomUUID()}/publish`]] as const) {
      expect((await app.inject({ method, url, headers: { origin }, ...(method === "POST" ? { payload: input } : {}) })).statusCode).toBe(403);
    }
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: { ...input, subjects: ["reading", "reading"], activities: [] } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: { ...input, theme: "<script>alert(1)</script>" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: `/api/parent/adventure-drafts/${randomUUID()}/publish`, headers, payload: { reviewed: false } })).statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("persiste borradores, publica atómicamente e integra juego, reanudación, voz y progreso sin soluciones", async () => {
    const fetchMock = provider();
    const { app, headers, path } = await setup();
    const response = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(response.statusCode).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const draft = response.json();
    expect(draft.activities).toHaveLength(11);
    expect(draft.activities[0].answer).toBe("Primero");
    expect(draft.activities[0].hint).toBe(generated().activities[0].hint);
    expect(draft.route.stops.map((stop: { startStep: number }) => stop.startStep)).toEqual([0, 2, 4, 6, 8, 10]);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(JSON.parse(sent.messages[1].content).iconGallery).toEqual(iconGallery);
    const reload = new LocalFileStore(path);
    expect((await reload.list("adventure-draft"))[0].adventure).toEqual(expect.objectContaining({ id: draft.id }));
    expect((await app.inject({ method: "GET", url: "/api/adventures" })).json().find((adventure: { id: string }) => adventure.id === draft.id)).toBeUndefined();
    const publish = () => app.inject({ method: "POST", url: `/api/parent/adventure-drafts/${draft.id}/publish`, headers, payload: { reviewed: true } });
    const published = await Promise.all([publish(), publish()]);
    expect(published.map((reply) => reply.statusCode)).toEqual([200, 200]);
    expect(published[0].json()).toEqual(published[1].json());
    expect(await reload.list("generated-adventure")).toHaveLength(1);
    expect((await app.inject({ method: "GET", url: "/api/parent/adventure-drafts", headers })).json()).toEqual([]);
    const catalog = (await app.inject({ method: "GET", url: "/api/adventures" })).json();
    expect(catalog.find((adventure: { id: string }) => adventure.id === draft.id)).toEqual(expect.objectContaining({ educationLevel: 2, subjects: input.subjects, length: 11 }));
    expect(JSON.stringify(catalog)).not.toContain("Solución privada");
    const wrongLevel = (await app.inject({ method: "POST", url: "/api/profiles", headers, payload: { name: "Otro nivel", educationLevel: 1 } })).json();
    expect((await app.inject({ method: "POST", url: "/api/game-sessions", headers, payload: { profileId: wrongLevel.id, adventureId: draft.id } })).statusCode).toBe(404);
    const profile = (await app.inject({ method: "POST", url: "/api/profiles", headers, payload: { name: "Exploradora", educationLevel: 2 } })).json();
    const start = () => app.inject({ method: "POST", url: "/api/game-sessions", headers, payload: { profileId: profile.id, adventureId: draft.id } });
    const game = (await start()).json();
    expect(game.activity.answer).toBeUndefined();
    expect(game.activity.explanation).toBeUndefined();
    const feedback = (await app.inject({ method: "POST", url: `/api/game-sessions/${game.id}/attempts`, headers, payload: { mutationId: randomUUID(), activityId: game.activity.id, answer: "Primero" } })).json();
    expect(feedback.correct).toBe(true);
    expect(feedback.message).toBe(draft.activities[0].explanation);
    expect(feedback.activity.answer).toBeUndefined();
    const { startGame } = await import("./game.js");
    expect((await startGame(reload, profile.id, draft.id))?.step).toBe(1);
    expect((await app.inject({ method: "GET", url: `/api/profiles/${profile.id}/progress` })).json()[0]).toEqual(expect.objectContaining({ educationLevel: 2, step: 1 }));
    expect((await app.inject({ method: "POST", url: `/api/game-sessions/${game.id}/voice-token`, headers })).statusCode).toBe(403);
    for (let index = 1; index < draft.activities.length; index++) {
      const activity = draft.activities[index];
      const result = (await app.inject({ method: "POST", url: `/api/game-sessions/${game.id}/attempts`, headers, payload: { mutationId: randomUUID(), activityId: activity.id, answer: activity.answer } })).json();
      expect(result.correct).toBe(true);
      expect(result.completed).toBe(index === draft.activities.length - 1);
    }
    expect((await app.inject({ method: "POST", url: `/api/game-sessions/${game.id}/restart`, headers })).json().step).toBe(0);
    expect((await start()).json().id).toBe(game.id);
  });
  it("rechaza materias, cantidades, tipos, respuestas y referencias visuales no válidos del proveedor", async () => {
    const cases = [
      (output: ReturnType<typeof generated>) => { output.activities[0].subject = "science"; },
      (output: ReturnType<typeof generated>) => { output.activities.pop(); },
      (output: ReturnType<typeof generated>) => { output.activities[0].answer = "No es una opción"; },
      (output: ReturnType<typeof generated>) => { output.stops[0].icon = "https://evil.test/image.svg"; },
      (output: ReturnType<typeof generated>) => { output.activities[0].visual = ["<svg/>"]; },
      (output: ReturnType<typeof generated>) => { output.activities[0].prompt = "<img src=x>"; },
      (output: ReturnType<typeof generated>) => { output.activities[0].options = ["Igual", "Igual"]; },
      (output: ReturnType<typeof generated>) => { output.activities[0].type = "ordering"; },
      (output: ReturnType<typeof generated>) => { output.activities[5].answer = ["Primero", "Primero", "Al final"]; },
      (output: ReturnType<typeof generated>) => { output.activities[0].hint = "La respuesta es Primero."; },
    ];
    for (const mutate of cases) {
      const output = generated(); mutate(output); provider(output);
      const { app, headers, store } = await setup();
      const reply = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
      expect(reply.statusCode).toBe(502);
      expect(reply.json().code).toBe("generation_invalid_output");
      expect(await store.list("adventure-draft")).toEqual([]);
    }
  });
  it("regenera solo el lote inválido y guarda el borrador cuando la respuesta corregida es válida", async () => {
    const mock = provider();
    const normal = mock.getMockImplementation()!;
    const invalid = generated().activities.slice(0, 3);
    invalid[0].answer = "No es una opción";
    mock.mockImplementationOnce(normal).mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ activities: invalid }) } }],
    })));
    const { app, headers, store } = await setup();
    const reply = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(reply.statusCode).toBe(201);
    expect(await store.list("adventure-draft")).toHaveLength(1);
    expect(mock).toHaveBeenCalledTimes(6);
    const rejected = JSON.parse(mock.mock.calls[1][1].body);
    const retried = JSON.parse(mock.mock.calls[2][1].body);
    expect(JSON.parse(retried.messages[1].content)).toEqual(JSON.parse(rejected.messages[1].content));
    expect(retried.messages[0].content).toContain("El lote anterior no cumplió la validación");
    expect(retried.messages[0].content).toContain("Reto 1: En multiple_choice y math_visual, answer debe coincidir exactamente con una opción.");
    expect(retried.messages[1].content).not.toContain("No es una opción");
  });
  it("limita los reintentos de un lote inválido y nunca guarda resultados parciales", async () => {
    const output = generated();
    output.activities[0].answer = "No es una opción";
    const mock = provider(output);
    const { app, headers, store } = await setup();
    const reply = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(reply.statusCode).toBe(502);
    expect(reply.json().code).toBe("generation_invalid_output");
    expect(mock).toHaveBeenCalledTimes(4);
    expect(await store.list("adventure-draft")).toEqual([]);
  });
  it("no inventa un fallback sin configuración ni persiste fallos/truncamiento del proveedor", async () => {
    for (const suffix of ["ENDPOINT", "DEPLOYMENT", "KEY"]) {
      vi.stubEnv(`AZURE_ADVENTURE_${suffix}`, ""); vi.stubEnv(`AZURE_FOUNDRY_${suffix}`, "");
    }
    const { app, headers, store } = await setup();
    const create = () => app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect((await create()).json().code).toBe("generation_not_configured");
    const mock = provider();
    mock.mockResolvedValueOnce(new Response("private provider details", { status: 500 }));
    const failed = await create();
    expect(failed.statusCode).toBe(502);
    expect(failed.body).not.toContain("private provider");
    mock.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "{}" } }] })));
    expect((await create()).json().code).toBe("generation_provider_failed");
    expect(await store.list("adventure-draft")).toEqual([]);
  });
  it("limita generación por adulto y usa diez patrones por materia con un reto final", async () => {
    const request: AdventureDraftRequest = { ...input, educationLevel: 3, subjects: ["mathematics", "reading", "english", "science"], perSubject: 10 };
    const mock = provider(generated(request));
    const { app, headers } = await setup();
    const replies = await Promise.all(Array.from({ length: 3 }, () => app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: request })));
    for (const reply of replies) {
      expect(reply.statusCode).toBe(201);
      expect(reply.json().activities).toHaveLength(41);
      expect(reply.json().route.stops.at(-1).startStep).toBe(40);
    }
    expect(new Set(replies.map((reply) => reply.json().id)).size).toBe(3);
    expect((await app.inject({ method: "GET", url: "/api/parent/adventure-drafts", headers })).json()).toHaveLength(3);
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: request })).statusCode).toBe(429);
    expect(mock).toHaveBeenCalledTimes(45);
    for (const call of mock.mock.calls) {
      const body = JSON.parse(call[1].body);
      expect(body.max_completion_tokens).toBeLessThan(2000);
      expect(body.max_tokens).toBeUndefined();
      const content = JSON.parse(body.messages[1].content);
      if (content.slots) expect(content.slots.length).toBeLessThanOrEqual(3);
    }
    expect((await app.inject({ method: "GET", url: "/api/icon-gallery" })).json()).toEqual(iconGallery);
  });
  it("no guarda la generación máxima si se trunca, excede límites o la red falla", async () => {
    const request: AdventureDraftRequest = { ...input, subjects: ["mathematics", "reading", "english", "science"], perSubject: 10 };
    const mock = provider(generated(request));
    const { app, headers, store } = await setup();
    const create = () => app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: request });
    mock.mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ finish_reason: "length", message: { content: JSON.stringify(generated(request)) } }],
    })));
    expect((await create()).json().code).toBe("generation_provider_failed");
    mock.mockResolvedValueOnce(new Response("x".repeat(250001)));
    expect((await create()).json().code).toBe("generation_provider_failed");
    mock.mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"));
    expect((await create()).json().code).toBe("generation_provider_failed");
    expect(await store.list("adventure-draft")).toEqual([]);
    expect(await store.list("generated-adventure")).toEqual([]);
    const init = mock.mock.calls[0][1];
    expect(JSON.parse(init.body).max_completion_tokens).toBe(1490);
    expect(JSON.parse(init.body).max_tokens).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it("respeta 429 Retry-After y nunca persiste una aventura con un lote posterior truncado", async () => {
    const mock = provider();
    const { app, headers, store } = await setup();
    mock.mockResolvedValueOnce(new Response("quota", { status: 429, headers: { "retry-after": "0" } }));
    const success = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(success.statusCode).toBe(201);
    expect(mock).toHaveBeenCalledTimes(6);
    expect(await store.list("adventure-draft")).toHaveLength(1);
    const normal = mock.getMockImplementation()!;
    mock.mockImplementationOnce(normal).mockImplementationOnce(normal).mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ finish_reason: "length", message: { content: "{}" } }],
    })));
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).json().code).toBe("generation_provider_failed");
    expect(await store.list("adventure-draft")).toHaveLength(1);
    mock.mockResolvedValueOnce(new Response("quota", { status: 429, headers: { "retry-after": "121" } }));
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).json().code).toBe("generation_provider_throttled");
    expect(await store.list("adventure-draft")).toHaveLength(1);
  });
  it("crea tarea inmediatamente, protege polling y persiste éxito junto con borrador", async () => {
    const mock = provider();
    const normal = mock.getMockImplementation()!;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    mock.mockImplementationOnce(async (...args) => { await gate; return normal(...args); });
    const { app, headers, store, path } = await setup();
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-jobs", headers: { origin }, payload: input })).statusCode).toBe(403);
    const reply = await app.inject({ method: "POST", url: "/api/parent/adventure-jobs", headers, payload: input });
    expect(reply.statusCode).toBe(202);
    expect(reply.json()).toEqual({ id: expect.any(String), status: "queued" });
    const { id } = reply.json();
    expect((await app.inject({ method: "GET", url: `/api/parent/adventure-jobs/${id}` })).statusCode).toBe(403);
    const pending = await app.inject({ method: "GET", url: `/api/parent/adventure-jobs/${id}`, headers });
    expect(["queued", "running"]).toContain(pending.json().status);
    expect(pending.json().draftId).toBeUndefined();
    expect(await store.list("adventure-draft")).toEqual([]);
    const session = (await store.list("parent"))[0];
    await store.commit([{ kind: "replace", doc: { ...session, expiresAt: 0 }, etag: session._etag! }]);
    expect((await app.inject({ method: "GET", url: `/api/parent/adventure-jobs/${id}`, headers })).statusCode).toBe(403);
    release();
    const unlocked = await app.inject({ method: "POST", url: "/api/parent/unlock", headers: { origin }, payload: { pin: "123456" } });
    const renewed = { origin, cookie: unlocked.headers["set-cookie"]!.toString().split(";")[0] };
    expect(await poll(app, renewed, id)).toEqual({ id, status: "succeeded", draftId: id });
    const reloaded = new LocalFileStore(path);
    expect((await reloaded.get<AdventureJob>(`adventure-job:${id}`))?.status).toBe("succeeded");
    expect((await reloaded.list("adventure-draft"))[0].adventure).toEqual(expect.objectContaining({ id }));
    expect((await app.inject({ method: "GET", url: `/api/parent/adventure-jobs/${randomUUID()}`, headers: renewed })).statusCode).toBe(404);
  });
  it("informa fallo asíncrono sin éxito falso ni borrador parcial", async () => {
    const mock = provider();
    mock.mockResolvedValueOnce(new Response("private provider details", { status: 500 }));
    const { app, headers, store } = await setup();
    const reply = await app.inject({ method: "POST", url: "/api/parent/adventure-jobs", headers, payload: input });
    expect(reply.statusCode).toBe(202);
    const result = await poll(app, headers, reply.json().id);
    expect(result.status).toBe("failed");
    expect(typeof result.error).toBe("string");
    expect(JSON.stringify(result)).not.toContain("private provider");
    expect(result.draftId).toBeUndefined();
    expect(await store.list("adventure-draft")).toEqual([]);
    expect((await store.get<AdventureJob>(`adventure-job:${reply.json().id}`))?.status).toBe("failed");
  });
  it("recupera tareas queued y leases expirados tras reinicio sin duplicar borradores", async () => {
    provider();
    const { app, headers, store, path } = await setup();
    await app.close();
    const ids = [randomUUID(), randomUUID()];
    for (const [index, id] of ids.entries()) {
      const now = new Date().toISOString();
      await store.commit([{ kind: "create", doc: {
        id: `adventure-job:${id}`, type: "adventure-job", householdId: household, principal: "local-household",
        request: input, status: index === 0 ? "queued" : "running", attempts: index, createdAt: now, updatedAt: now,
        ...(index ? { leaseOwner: "dead-worker", leaseUntil: 0 } : {}),
      } }]);
    }
    const restored = await buildApp({ store: new LocalFileStore(path), production: false, pin: "123456", proxySecret: "", allowedPrincipals: [] });
    apps.push(restored);
    for (const id of ids) expect(await poll(restored, headers, id)).toEqual({ id, status: "succeeded", draftId: id });
    expect(await store.list("adventure-draft")).toHaveLength(2);
    for (const id of ids) expect(await poll(restored, headers, id)).toEqual({ id, status: "succeeded", draftId: id });
    expect(await store.list("adventure-draft")).toHaveLength(2);
  });
  it("reanuda una tarea interrumpida al cerrar y falla explícitamente tras agotar recuperaciones", async () => {
    const mock = provider();
    const normal = mock.getMockImplementation()!;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    mock.mockImplementationOnce(async (...args) => { await gate; return normal(...args); });
    const { app, headers, store, path } = await setup();
    const created = await app.inject({ method: "POST", url: "/api/parent/adventure-jobs", headers, payload: input });
    const id = created.json().id;
    for (let index = 0; index < 100; index++) {
      const status = (await app.inject({ method: "GET", url: `/api/parent/adventure-jobs/${id}`, headers })).json().status;
      if (status === "running") break;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await app.close();
    expect((await store.get<AdventureJob>(`adventure-job:${id}`))?.status).toBe("queued");
    expect(await store.list("adventure-draft")).toEqual([]);
    release();
    const exhausted = randomUUID();
    const now = new Date().toISOString();
    await store.commit([{ kind: "create", doc: {
      id: `adventure-job:${exhausted}`, type: "adventure-job", householdId: household, principal: "local-household",
      request: input, status: "running", attempts: 3, createdAt: now, updatedAt: now, leaseOwner: "dead-worker", leaseUntil: 0,
    } }]);
    const restored = await buildApp({ store: new LocalFileStore(path), production: false, pin: "123456", proxySecret: "", allowedPrincipals: [] });
    apps.push(restored);
    expect(await poll(restored, headers, id)).toEqual({ id, status: "succeeded", draftId: id });
    expect((await poll(restored, headers, exhausted)).status).toBe("failed");
    expect(await store.list("adventure-draft")).toHaveLength(1);
  });
  it("usa Azure v1 Chat Completions con gpt-5.6-luna y presupuesto de razonamiento configurable", async () => {
    const mock = provider();
    vi.stubEnv("AZURE_ADVENTURE_DEPLOYMENT", "gpt-5.6-luna");
    vi.stubEnv("AZURE_ADVENTURE_REASONING_EFFORT", "none");
    const { app, headers } = await setup();
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).statusCode).toBe(201);
    for (const [url, init] of mock.mock.calls) {
      expect(url).toBe("https://coco-test.openai.azure.com/openai/v1/chat/completions");
      const body = JSON.parse(init.body);
      expect(body.model).toBe("gpt-5.6-luna");
      expect(body.reasoning_effort).toBe("none");
      expect(body.max_completion_tokens).toBeGreaterThan(0);
      expect(body.max_tokens).toBeUndefined();
      expect(body.temperature).toBeUndefined();
      expect(body.tools).toBeUndefined();
    }
    vi.stubEnv("AZURE_ADVENTURE_REASONING_EFFORT", "low");
    vi.stubEnv("AZURE_ADVENTURE_REASONING_TOKEN_BUDGET", "500");
    const previous = mock.mock.calls.length;
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).statusCode).toBe(201);
    expect(JSON.parse(mock.mock.calls[previous][1].body)).toEqual(expect.objectContaining({ max_completion_tokens: 1540, reasoning_effort: "low" }));
    const successfulCalls = mock.mock.calls.length;
    vi.stubEnv("AZURE_ADVENTURE_REASONING_TOKEN_BUDGET", "-1");
    const invalid = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(invalid.statusCode).toBe(503);
    expect(invalid.json().code).toBe("generation_not_configured");
    expect(mock).toHaveBeenCalledTimes(successfulCalls);
  });
  it("usa managed identity en producción para GPT-6-luna sin clave y reutiliza el token entre lotes", async () => {
    const mock = provider();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AZURE_ADVENTURE_AUTH_MODE", "");
    vi.stubEnv("AZURE_ADVENTURE_KEY", "");
    vi.stubEnv("AZURE_FOUNDRY_KEY", "");
    vi.stubEnv("AZURE_ADVENTURE_ENDPOINT", "https://shared-resource.cognitiveservices.azure.com");
    vi.stubEnv("AZURE_ADVENTURE_DEPLOYMENT", "gpt-6-luna");
    vi.stubEnv("AZURE_ADVENTURE_REASONING_EFFORT", "none");
    vi.stubEnv("AZURE_ADVENTURE_MANAGED_IDENTITY_CLIENT_ID", "identity-client-id");
    identity.getToken.mockResolvedValue({ token: "test-identity-token", expiresOnTimestamp: Date.now() + 3600000 });
    const { app, headers } = await setup();
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).statusCode).toBe(201);
    expect(identity.managed).toHaveBeenCalledWith({ clientId: "identity-client-id" });
    expect(identity.local).not.toHaveBeenCalled();
    expect(identity.getToken).toHaveBeenCalledTimes(1);
    expect(identity.getToken.mock.calls[0][0]).toBe("https://cognitiveservices.azure.com/.default");
    for (const [url, init] of mock.mock.calls) {
      expect(url).toBe("https://shared-resource.cognitiveservices.azure.com/openai/v1/chat/completions");
      expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer test-identity-token" });
      expect(JSON.parse(init.body)).toEqual(expect.objectContaining({ model: "gpt-6-luna", max_completion_tokens: expect.any(Number), reasoning_effort: "none" }));
      expect(JSON.parse(init.body).max_tokens).toBeUndefined();
    }
  });
  it("no cae a clave cuando falla identidad y rechaza api_key en producción", async () => {
    const mock = provider();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AZURE_ADVENTURE_AUTH_MODE", "managed_identity");
    identity.getToken.mockRejectedValue(new Error("sensitive identity details"));
    const { app, headers, store } = await setup();
    const failed = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(failed.statusCode).toBe(503);
    expect(failed.json().code).toBe("generation_auth_failed");
    expect(failed.body).not.toContain("sensitive");
    expect(mock).not.toHaveBeenCalled();
    expect(await store.list("adventure-draft")).toEqual([]);
    vi.stubEnv("AZURE_ADVENTURE_AUTH_MODE", "api_key");
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).json().code).toBe("generation_not_configured");
    expect(mock).not.toHaveBeenCalled();
    vi.stubEnv("AZURE_ADVENTURE_AUTH_MODE", "managed_identity");
    identity.getToken.mockResolvedValue({ token: "test-token", expiresOnTimestamp: Date.now() + 3600000 });
    mock.mockResolvedValueOnce(new Response("private permission details", { status: 403 }));
    const denied = await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input });
    expect(denied.statusCode).toBe(503);
    expect(denied.json().code).toBe("generation_auth_failed");
    expect(denied.body).not.toContain("private permission");
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls[0][1].headers["api-key"]).toBeUndefined();
  });
  it("permite autenticación local explícita sin copiar claves y renueva tokens próximos a caducar", async () => {
    const mock = provider();
    vi.stubEnv("AZURE_ADVENTURE_AUTH_MODE", "managed_identity");
    identity.getToken.mockResolvedValueOnce({ token: "short-token", expiresOnTimestamp: Date.now() + 10000 })
      .mockResolvedValue({ token: "renewed-token", expiresOnTimestamp: Date.now() + 3600000 });
    const { app, headers } = await setup();
    expect((await app.inject({ method: "POST", url: "/api/parent/adventure-drafts", headers, payload: input })).statusCode).toBe(201);
    expect(identity.local).toHaveBeenCalled();
    expect(identity.managed).not.toHaveBeenCalled();
    expect(identity.getToken).toHaveBeenCalledTimes(2);
    expect(mock.mock.calls[0][1].headers.Authorization).toBe("Bearer short-token");
    expect(mock.mock.calls[1][1].headers.Authorization).toBe("Bearer renewed-token");
    expect(mock.mock.calls[0][1].headers["api-key"]).toBeUndefined();
  });
});
