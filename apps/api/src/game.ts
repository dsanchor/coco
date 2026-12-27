import { createHash, randomUUID } from "node:crypto";
import { isCorrect, publicActivity } from "./content.js";
import { resolveActivities, resolveAdventure } from "./drafts.js";
import { household, type Doc, type Store } from "./store.js";

export type Profile = Doc & { name: string; xp: number; stars: number; voiceEnabled: boolean; microphoneEnabled?: boolean; cloudConversationEnabled?: boolean; educationLevel: number; createdAt: string };
export type GameSession = Doc & { profileId: string; adventureId: string; educationLevel: number; step: number; incorrectAttempts: number; completedAt: string | null; firstCompletedAt?: string | null; rewardGranted?: boolean; updatedAt: string };
export type Attempt = Doc & { sessionId: string; subject: string; correct: boolean; result: Feedback; createdAt: string };
export type Feedback = { correct: boolean; message: string; hint: string | null; earned: number; completed: boolean; step: number; total: number; activity: ReturnType<typeof publicActivity> | null };
export const profileDocumentId = (id: string) => `profile:${id}`;
const gameDocumentId = (profileId: string, adventureId: string, level: number) => `game:${createHash("sha256").update(`${profileId}:${adventureId}:${level}`).digest("hex")}`;
const attemptDocumentId = (gameId: string, mutationId: string) => `attempt:${createHash("sha256").update(`${gameId}:${mutationId}`).digest("hex")}`;
export function profilePublic(doc: Profile) {
  return { id: doc.id.slice("profile:".length), name: doc.name, xp: doc.xp, stars: doc.stars, voiceEnabled: doc.voiceEnabled, microphoneEnabled: doc.microphoneEnabled ?? false, cloudConversationEnabled: doc.cloudConversationEnabled ?? false, educationLevel: doc.educationLevel };
}
export async function createProfile(store: Store, name: string, educationLevel: number) {
  const profile: Profile = { id: profileDocumentId(randomUUID()), type: "profile", householdId: household, name, educationLevel, xp: 0, stars: 0, voiceEnabled: true, microphoneEnabled: false, cloudConversationEnabled: false, createdAt: new Date().toISOString() };
  if (!await store.commit([{ kind: "create", doc: profile }])) throw new Error("Unable to create profile");
  return profilePublic(profile);
}
export async function updateProfile(store: Store, id: string, update: { voiceEnabled?: boolean; microphoneEnabled?: boolean; cloudConversationEnabled?: boolean; educationLevel?: number }) {
  for (let i = 0; i < 5; i++) {
    const profile = await store.get<Profile>(profileDocumentId(id));
    if (!profile) return null;
    if (await store.commit([{ kind: "replace", doc: { ...profile, ...update }, etag: profile._etag! }])) return profilePublic({ ...profile, ...update });
  }
  throw new Error("Profile update conflict");
}
export async function startGame(store: Store, profileId: string, adventureId: string) {
  const profile = await store.get<Profile>(profileDocumentId(profileId));
  const adventure = await resolveAdventure(store, adventureId);
  if (!profile || !adventure) return null;
  const level = "educationLevel" in adventure && typeof adventure.educationLevel === "number" ? adventure.educationLevel : profile.educationLevel;
  if (level !== profile.educationLevel) return null;
  const id = gameDocumentId(profileId, adventureId, level);
  let game = await store.get<GameSession>(id);
  if (!game) {
    const fresh: GameSession = { id, type: "game", householdId: household, profileId, adventureId, educationLevel: level, step: 0, incorrectAttempts: 0, completedAt: null, firstCompletedAt: null, rewardGranted: false, updatedAt: new Date().toISOString() };
    if (await store.commit([{ kind: "create", doc: fresh }])) game = fresh;
    else game = await store.get<GameSession>(id);
  }
  if (!game) throw new Error("Unable to start game");
  const activities = await resolveActivities(store, adventureId, game.educationLevel);
  return { id: game.id, step: game.step, completedAt: game.completedAt, total: activities.length, activity: activities[game.step] ? publicActivity(activities[game.step]) : null };
}
export async function answerGame(store: Store, id: string, body: { mutationId: string; activityId: string; answer: string | string[] }): Promise<Feedback | "not_found" | "stale"> {
  const attemptId = attemptDocumentId(id, body.mutationId);
  for (let i = 0; i < 8; i++) {
    const previous = await store.get<Attempt>(attemptId);
    if (previous) return previous.result;
    const game = await store.get<GameSession>(id);
    if (!game) return "not_found";
    const profile = await store.get<Profile>(profileDocumentId(game.profileId));
    if (!profile) return "not_found";
    const activities = await resolveActivities(store, game.adventureId, game.educationLevel);
    const activity = activities[game.step];
    if (!activity || activity.id !== body.activityId) return "stale";
    const correct = isCorrect(activity, body.answer);
    const step = game.step + (correct ? 1 : 0);
    const completed = correct && step === activities.length;
    const earned = correct ? 10 + (completed ? 20 : 0) : game.incorrectAttempts < 2 ? 1 : 0;
    const result: Feedback = { correct, message: correct ? activity.explanation : "¡Casi! Probemos otra vez.", hint: correct ? null : activity.hint, earned, completed, step, total: activities.length, activity: correct ? (activities[step] ? publicActivity(activities[step]) : null) : publicActivity(activity) };
    const now = new Date().toISOString();
    const attempt: Attempt = { id: attemptId, type: "attempt", householdId: household, sessionId: id, subject: activity.subject, correct, result, createdAt: now };
    const alreadyRewarded = game.rewardGranted ?? Boolean(game.completedAt);
    const nextGame: GameSession = { ...game, step, incorrectAttempts: correct ? 0 : game.incorrectAttempts + 1, completedAt: completed ? now : game.completedAt, firstCompletedAt: game.firstCompletedAt ?? (completed ? now : null), rewardGranted: alreadyRewarded || completed, updatedAt: now };
    const nextProfile: Profile = { ...profile, xp: profile.xp + earned, stars: profile.stars + (completed && !alreadyRewarded ? 1 : 0) };
    if (await store.commit([
      { kind: "replace", doc: nextGame, etag: game._etag! },
      { kind: "replace", doc: nextProfile, etag: profile._etag! },
      { kind: "create", doc: attempt },
    ])) return result;
  }
  throw new Error("Game update conflict");
}
export async function restartGame(store: Store, id: string) {
  for (let i = 0; i < 5; i++) {
    const game = await store.get<GameSession>(id);
    if (!game) return "not_found";
    if (!game.completedAt) return "incomplete";
    const next: GameSession = { ...game, step: 0, incorrectAttempts: 0, firstCompletedAt: game.firstCompletedAt ?? game.completedAt, rewardGranted: true, completedAt: null, updatedAt: new Date().toISOString() };
    if (await store.commit([{ kind: "replace", doc: next, etag: game._etag! }])) {
      const activities = await resolveActivities(store, game.adventureId, game.educationLevel);
      return { id: game.id, step: 0, completedAt: null, total: activities.length, activity: publicActivity(activities[0]) };
    }
  }
  throw new Error("Game restart conflict");
}
export async function getProgress(store: Store, profileId: string) {
  const games = (await store.list<GameSession>("game")).filter((game) => game.profileId === profileId);
  const attempts = await store.list<Attempt>("attempt");
  return games.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((game) => {
    const matching = attempts.filter((attempt) => attempt.sessionId === game.id);
    return { adventureId: game.adventureId, educationLevel: game.educationLevel, step: game.step, completedAt: game.firstCompletedAt ?? game.completedAt, attempts: matching.length, correct: matching.filter((attempt) => attempt.correct).length };
  });
}
