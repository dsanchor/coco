import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildApp } from "./app.js";
import { LocalFileStore } from "./store.js";

const root = await mkdtemp(join(tmpdir(), "coco-tests-"));
let index = 0;
const secret = "test-proxy-secret-0123456789-abcdefgh";
const principalHeader = Buffer.from(JSON.stringify({ claims: [{ typ: "oid", val: "test-principal" }] })).toString("base64");
const trusted = { "x-coco-proxy-secret": secret, "x-coco-principal": principalHeader, origin: "https://coco.test" };
const instances: Awaited<ReturnType<typeof buildApp>>[] = [];
async function setup() {
  const file = join(root, `data-${index++}.json`);
  const store = new LocalFileStore(file);
  const app = await buildApp({ store, production: true, pin: "123456", proxySecret: secret, allowedPrincipals: ["test-principal"], appOrigin: "https://coco.test" });
  instances.push(app);
  return { app, store, file };
}
afterEach(async () => { await Promise.all(instances.splice(0).map((app) => app.close())); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("API y progreso", () => {
  it("rechaza accesos sin proxy, orígenes ajenos y administración sin PIN", async () => {
    const { app } = await setup();
    expect((await app.inject({ method: "GET", url: "/api/profiles" })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/api/parent/unlock", headers: { ...trusted, origin: "https://other.test" }, payload: { pin: "123456" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/api/profiles", headers: trusted, payload: { name: "Prueba" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/api/parent/unlock", headers: trusted, payload: { pin: "999999" } })).statusCode).toBe(401);
  });
  it("solo permite reconocer voz si un adulto activa el micrófono", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "fake-test-key");
    vi.stubEnv("AZURE_SPEECH_REGION", "francecentral");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("test-token", { status: 200 })));
    const { app } = await setup();
    const unlocked = await app.inject({ method: "POST", url: "/api/parent/unlock", headers: trusted, payload: { pin: "123456" } });
    const headers = { ...trusted, cookie: unlocked.headers["set-cookie"]!.toString().split(";")[0] };
    const profile = (await app.inject({ method: "POST", url: "/api/profiles", headers, payload: { name: "Prueba", educationLevel: 1 } })).json();
    const game = (await app.inject({ method: "POST", url: "/api/game-sessions", headers, payload: { profileId: profile.id, adventureId: "bosque" } })).json();
    const token = () => app.inject({ method: "POST", url: `/api/game-sessions/${game.id}/voice-token`, headers: trusted });
    expect((await token()).statusCode).toBe(403);
    expect((await app.inject({ method: "PATCH", url: `/api/profiles/${profile.id}`, headers: trusted, payload: { microphoneEnabled: true } })).statusCode).toBe(403);
    expect((await app.inject({ method: "PATCH", url: `/api/profiles/${profile.id}`, headers, payload: { microphoneEnabled: true } })).statusCode).toBe(200);
    const enabled = await token();
    expect(enabled.statusCode).toBe(200);
    expect(enabled.headers["cache-control"]).toBe("no-store");
    expect(enabled.json()).toEqual({ token: "test-token", region: "francecentral" });
    await app.inject({ method: "PATCH", url: `/api/profiles/${profile.id}`, headers, payload: { voiceEnabled: false } });
    expect((await token()).statusCode).toBe(403);
  });
  it("permite conversar sobre el reto activo y reserva la autorización de IA a la familia", async () => {
    const { app } = await setup();
    const unlocked = await app.inject({ method: "POST", url: "/api/parent/unlock", headers: trusted, payload: { pin: "123456" } });
    const headers = { ...trusted, cookie: unlocked.headers["set-cookie"]!.toString().split(";")[0] };
    const profile = (await app.inject({ method: "POST", url: "/api/profiles", headers, payload: { name: "Prueba" } })).json();
    expect(profile.cloudConversationEnabled).toBe(false);
    const game = (await app.inject({ method: "POST", url: "/api/game-sessions", headers, payload: { profileId: profile.id, adventureId: "bosque" } })).json();
    const url = `/api/game-sessions/${game.id}/conversation`;
    expect((await app.inject({ method: "PATCH", url: `/api/profiles/${profile.id}`, headers: trusted, payload: { cloudConversationEnabled: true } })).statusCode).toBe(403);
    const reply = await app.inject({ method: "POST", url, headers: trusted, payload: { activityId: game.activity.id, message: "¿Me ayudas?" } });
    expect(reply.statusCode).toBe(200);
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.json().source).toBe("local");
    expect((await app.inject({ method: "POST", url, headers: trusted, payload: { activityId: "otro", message: "Hola" } })).statusCode).toBe(409);
    expect((await app.inject({ method: "PATCH", url: `/api/profiles/${profile.id}`, headers, payload: { cloudConversationEnabled: true } })).json().cloudConversationEnabled).toBe(true);
  });
  it("persiste avances por nivel y no duplica recompensas con reintentos concurrentes", async () => {
    const { app, file } = await setup();
    const unlocked = await app.inject({ method: "POST", url: "/api/parent/unlock", headers: trusted, payload: { pin: "123456" } });
    const cookie = unlocked.headers["set-cookie"]!.toString().split(";")[0];
    const headers = { ...trusted, cookie };
    const created = await app.inject({ method: "POST", url: "/api/profiles", headers, payload: { name: "Perfil de prueba", educationLevel: 2 } });
    const profileId = created.json().id as string;
    const start = (await app.inject({ method: "POST", url: "/api/game-sessions", headers, payload: { profileId, adventureId: "bosque" } })).json();
    expect(start.activity.prompt).toContain("7 manzanas");
    expect(start.activity.answer).toBeUndefined();
    const payload = { mutationId: randomUUID(), activityId: start.activity.id, answer: "12" };
    const replies = await Promise.all([1, 2].map(() => app.inject({ method: "POST", url: `/api/game-sessions/${start.id}/attempts`, headers, payload })));
    expect(replies[0].json()).toEqual(replies[1].json());
    expect(replies[0].json().correct).toBe(true);
    const profiles = (await app.inject({ method: "GET", url: "/api/profiles", headers })).json();
    expect(profiles.find((item: { id: string }) => item.id === profileId).xp).toBe(10);
    await app.inject({ method: "PATCH", url: `/api/profiles/${profileId}`, headers, payload: { educationLevel: 3 } });
    const changed = (await app.inject({ method: "POST", url: "/api/game-sessions", headers, payload: { profileId, adventureId: "bosque" } })).json();
    expect(changed.id).not.toBe(start.id);
    expect(changed.activity.prompt).toContain("4 cestas");
    await app.inject({ method: "PATCH", url: `/api/profiles/${profileId}`, headers, payload: { educationLevel: 2 } });
    const reloaded = new LocalFileStore(file);
    const { startGame } = await import("./game.js");
    const resumed = await startGame(reloaded, profileId, "bosque");
    expect(resumed?.id).toBe(start.id);
    expect(resumed?.step).toBe(1);
  });
  it("permite repetir aventuras sin volver a conceder la misma estrella", async () => {
    const { store } = await setup();
    const { createProfile, startGame, answerGame, restartGame, getProgress } = await import("./game.js");
    const profile = await createProfile(store, "Exploradora", 1);
    const game = await startGame(store, profile.id, "bosque");
    expect(game).not.toBeNull();
    for (let round = 0; round < 2; round++) {
      for (const [activityId, answer] of [["bosque-1", "5"], ["bosque-2", "Junto al árbol"], ["bosque-3", "Red"]]) {
        const result = await answerGame(store, game!.id, { mutationId: randomUUID(), activityId, answer });
        expect(typeof result === "object" && result.correct).toBe(true);
      }
      if (round === 0) {
        expect(typeof await restartGame(store, game!.id)).toBe("object");
        expect((await getProgress(store, profile.id))[0].completedAt).toBeTruthy();
      }
    }
    const saved = await store.get(`profile:${profile.id}`);
    expect(saved?.stars).toBe(1);
  });
  it("guarda las paradas de una ruta y permite completar su reto final", async () => {
    const { store, file } = await setup();
    const { createProfile, startGame, answerGame } = await import("./game.js");
    const { activitiesForLevel } = await import("./content.js");
    const profile = await createProfile(store, "Perfil de prueba", 2);
    const game = await startGame(store, profile.id, "rio-luminoso");
    const activities = activitiesForLevel("rio-luminoso", 2);
    for (const [index, activity] of activities.entries()) {
      const result = await answerGame(store, game!.id, { mutationId: randomUUID(), activityId: activity.id, answer: activity.answer });
      expect(typeof result === "object" && result.correct).toBe(true);
      if (index === 3) {
        const resumed = await startGame(new LocalFileStore(file), profile.id, "rio-luminoso");
        expect(resumed?.step).toBe(4);
        expect(resumed?.activity?.id).toBe(activities[4].id);
      }
    }
    const finished = await startGame(store, profile.id, "rio-luminoso");
    expect(finished?.completedAt).toBeTruthy();
    expect(finished?.activity).toBeNull();
    expect((await store.get(`profile:${profile.id}`))?.stars).toBe(1);
  });
});

import { afterAll } from "vitest";
afterAll(async () => { await rm(root, { recursive: true, force: true }); });
