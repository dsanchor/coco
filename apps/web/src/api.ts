export type Profile = { id: string; name: string; xp: number; stars: number; voiceEnabled: boolean; microphoneEnabled?: boolean; cloudConversationEnabled?: boolean; educationLevel: number };
export type World = { id: string; title: string; icon: string; color: string; description: string };
export type AdventureRoute = { icon: string; color: string; stops: { name: string; icon: string; story: string; startStep?: number }[] };
export type Adventure = { id: string; world: string; title: string; description: string; length: number; educationLevel?: number; route?: AdventureRoute };
export type Activity = { id: string; type: "multiple_choice" | "math_visual" | "ordering"; subject: string; prompt: string; visual?: string[]; options: string[]; hint: string };
export type Subject = "mathematics" | "reading" | "english" | "science";
export type AdventureDraft = { id: string; title: string; description: string; educationLevel: number; subjects: Subject[]; route: AdventureRoute; activities: (Activity & { answer: string | string[]; explanation: string })[] };
export type AdventureJob = { id: string; status: "queued" | "running" | "succeeded" | "failed"; draftId?: string; error?: string };
export type Game = { id: string; step: number; total: number; completedAt?: string; activity: Activity | null };
export type Feedback = { correct: boolean; message: string; hint: string | null; earned: number; completed: boolean; step: number; total: number; activity: Activity | null };
export type Progress = { adventureId: string; educationLevel: number; step: number; completedAt: string | null; attempts: number; correct: number };

export function adventureVisibleForProfile(adventure: Adventure, profile?: Profile): boolean {
  return adventure.educationLevel === undefined || adventure.educationLevel === profile?.educationLevel;
}
export function routeStopIndex(route: AdventureRoute, step: number): number {
  let current = 0;
  route.stops.forEach((stop, index) => {
    if (step >= (stop.startStep ?? index * 4)) current = index;
  });
  return route.stops.length ? current : -1;
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { ...(options?.body ? { "Content-Type": "application/json" } : {}), ...options?.headers },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.error || "No se pudo conectar con Coco.", response.status);
  }
  return response.json() as Promise<T>;
}
export const post = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
