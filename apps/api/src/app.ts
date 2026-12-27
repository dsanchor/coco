import Fastify from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { answerSchema, createProfileSchema, educationLevelSchema, voiceSchema } from "@coco/contracts";
import { activitiesForLevel, adventures, worlds } from "./content.js";
import { answerGame, createProfile, getProgress, profileDocumentId, profilePublic, restartGame, startGame, updateProfile, type GameSession, type Profile } from "./game.js";
import { household, type Doc, type Store } from "./store.js";
import { issueSpeechToken, synthesizeSpeech } from "./voice.js";

type Settings = { store: Store; production: boolean; pin: string; proxySecret: string; allowedPrincipals: string[]; appOrigin?: string };
type ParentSession = Doc & { principal: string; expiresAt: number; ttl: number };
function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
function equalSecret(a: string, b: string) { return timingSafeEqual(Buffer.from(hash(a), "hex"), Buffer.from(hash(b), "hex")); }

export async function buildApp(settings: Settings) {
  const { store, production, pin, proxySecret, allowedPrincipals, appOrigin } = settings;
  const app = Fastify({ logger: { level: "warn" }, bodyLimit: 65536 });
  await app.register(cookie);
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(rateLimit, { global: false });

  function principal(headers: Record<string, string | string[] | undefined>): string | null {
    if (!production) return "local-household";
    const proxy = headers["x-coco-proxy-secret"];
    const encoded = headers["x-coco-principal"];
    if (typeof proxy !== "string" || !equalSecret(proxy, proxySecret) || typeof encoded !== "string" || encoded.length > 16384) return null;
    try {
      const parsed = z.object({
        claims: z.array(z.object({ typ: z.string(), val: z.string() })),
      }).parse(JSON.parse(Buffer.from(encoded, "base64").toString("utf8")));
      const id = parsed.claims.find((claim) => claim.typ === "http://schemas.microsoft.com/identity/claims/objectidentifier" || claim.typ === "oid")?.val;
      return id && allowedPrincipals.includes(id) ? id : null;
    } catch { return null; }
  }
  async function isParent(token: string | undefined, user: string) {
    if (!token) return false;
    const session = await store.get<ParentSession>(`parent:${hash(token)}`);
    return !!session && session.principal === user && session.expiresAt > Date.now();
  }
  async function activeContext(id: string) {
    const game = await store.get<GameSession>(id);
    if (!game || game.completedAt) return null;
    const profile = await store.get<Profile>(profileDocumentId(game.profileId));
    const activity = activitiesForLevel(game.adventureId, game.educationLevel)[game.step];
    return profile && activity ? { game, profile, activity } : null;
  }
  app.addHook("onRequest", async (request, reply) => {
    if (request.url.startsWith("/health/")) return;
    if (!principal(request.headers)) return reply.code(401).send({ error: "No autorizado" });
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const allowed = production ? [appOrigin] : ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"];
      if (!request.headers.origin || !allowed.includes(request.headers.origin)) return reply.code(403).send({ error: "Origen no autorizado" });
    }
  });
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof z.ZodError) return reply.code(400).send({ error: "Datos no válidos" });
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = typeof error === "object" && error !== null && "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : 500;
    app.log.error({ message }, "Request failed");
    return reply.code(status < 500 ? status : 500).send({ error: "No se pudo completar la petición" });
  });

  app.get("/health/live", async () => ({ status: "ok" }));
  app.get("/health/ready", async (_request, reply) => {
    try { await store.ready(); return { status: "ok" }; }
    catch { return reply.code(503).send({ status: "unavailable" }); }
  });
  app.get("/api/session", async (request) => ({ parent: await isParent(request.cookies.coco_parent, principal(request.headers)!) }));
  app.post("/api/parent/unlock", { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } }, async (request, reply) => {
    const body = z.object({ pin: z.string().regex(/^\d{6,12}$/) }).parse(request.body);
    if (!equalSecret(body.pin, pin)) return reply.code(401).send({ error: "PIN incorrecto" });
    const token = randomBytes(32).toString("base64url");
    const session: ParentSession = { id: `parent:${hash(token)}`, type: "parent", householdId: household, principal: principal(request.headers)!, expiresAt: Date.now() + 600000, ttl: 600 };
    if (!await store.commit([{ kind: "create", doc: session }])) throw new Error("Unable to create parent session");
    reply.setCookie("coco_parent", token, { httpOnly: true, secure: production, sameSite: "strict", path: "/", maxAge: 600 });
    return { parent: true };
  });
  app.post("/api/parent/lock", async (request, reply) => {
    const token = request.cookies.coco_parent;
    if (token) {
      const id = `parent:${hash(token)}`;
      if (await store.get(id)) await store.commit([{ kind: "delete", id }]);
    }
    reply.clearCookie("coco_parent", { path: "/" });
    return { parent: false };
  });
  app.get("/api/profiles", async () => (await store.list<Profile>("profile")).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(profilePublic));
  app.post("/api/profiles", async (request, reply) => {
    if (!await isParent(request.cookies.coco_parent, principal(request.headers)!)) return reply.code(403).send({ error: "Desbloquea el panel parental" });
    const { name, educationLevel } = createProfileSchema.parse(request.body);
    return reply.code(201).send(await createProfile(store, name, educationLevel));
  });
  app.patch<{ Params: { id: string } }>("/api/profiles/:id", async (request, reply) => {
    if (!await isParent(request.cookies.coco_parent, principal(request.headers)!)) return reply.code(403).send({ error: "Desbloquea el panel parental" });
    const update = z.object({ voiceEnabled: z.boolean().optional(), microphoneEnabled: z.boolean().optional(), educationLevel: educationLevelSchema.optional() }).refine((value) => Object.keys(value).length > 0).parse(request.body);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const profile = await updateProfile(store, id, update);
    return profile ?? reply.code(404).send({ error: "Perfil no encontrado" });
  });
  app.get("/api/worlds", async () => worlds);
  app.get("/api/adventures", async () => adventures.map(({ activities, ...adventure }) => ({ ...adventure, length: activities.length })));
  app.get<{ Params: { id: string } }>("/api/profiles/:id/progress", async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    return getProgress(store, id);
  });
  app.post("/api/game-sessions", async (request, reply) => {
    const { profileId, adventureId } = z.object({ profileId: z.string().uuid(), adventureId: z.string() }).parse(request.body);
    const game = await startGame(store, profileId, adventureId);
    return game ?? reply.code(404).send({ error: "Perfil o aventura no encontrada" });
  });
  app.post<{ Params: { id: string } }>("/api/game-sessions/:id/attempts", async (request, reply) => {
    const { id } = z.object({ id: z.string().regex(/^game:[a-f0-9]{64}$/) }).parse(request.params);
    const body = z.object({ mutationId: z.string().uuid(), activityId: z.string(), answer: answerSchema }).parse(request.body);
    const result = await answerGame(store, id, body);
    if (result === "not_found") return reply.code(404).send({ error: "Partida no encontrada" });
    if (result === "stale") return reply.code(409).send({ error: "Esta actividad ya no está activa" });
    return result;
  });
  app.post<{ Params: { id: string } }>("/api/game-sessions/:id/restart", async (request, reply) => {
    const { id } = z.object({ id: z.string().regex(/^game:[a-f0-9]{64}$/) }).parse(request.params);
    const result = await restartGame(store, id);
    if (result === "not_found") return reply.code(404).send({ error: "Partida no encontrada" });
    if (result === "incomplete") return reply.code(409).send({ error: "Termina primero la aventura" });
    return result;
  });
  app.post<{ Params: { id: string } }>("/api/game-sessions/:id/voice-token", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
    const { id } = z.object({ id: z.string().regex(/^game:[a-f0-9]{64}$/) }).parse(request.params);
    const context = await activeContext(id);
    if (!context) return reply.code(404).send({ error: "No hay una actividad activa" });
    if (!context.profile.voiceEnabled || !context.profile.microphoneEnabled) return reply.code(403).send({ error: "El micrófono no está activado para este perfil" });
    try {
      const token = await issueSpeechToken();
      if (!token) return reply.code(503).send({ error: "El reconocimiento de voz no está configurado" });
      return reply.header("Cache-Control", "no-store").send(token);
    } catch { return reply.code(503).send({ error: "El reconocimiento de voz no está disponible" }); }
  });
  app.post("/api/voice/synthesize", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request, reply) => {
    const { text, language } = voiceSchema.parse(request.body);
    try {
      const audio = await synthesizeSpeech(text, language);
      if (!audio) return reply.code(503).send({ error: "Voz no configurada" });
      reply.header("Cache-Control", "no-store").type("audio/mpeg");
      return reply.send(audio);
    } catch { return reply.code(503).send({ error: "Voz no disponible" }); }
  });
  return app;
}
