export type Profile = { id: string; name: string; xp: number; stars: number; voiceEnabled: boolean; microphoneEnabled?: boolean; educationLevel: number };
export type World = { id: string; title: string; icon: string; color: string; description: string };
export type Adventure = { id: string; world: string; title: string; description: string; length: number; route?: { icon: string; color: string; stops: { name: string; icon: string; story: string }[] } };
export type Activity = { id: string; type: "multiple_choice" | "math_visual" | "ordering"; subject: string; prompt: string; visual?: string[]; options: string[]; hint: string };
export type Game = { id: string; step: number; total: number; completedAt?: string; activity: Activity | null };
export type Feedback = { correct: boolean; message: string; hint: string | null; earned: number; completed: boolean; step: number; total: number; activity: Activity | null };
export type Progress = { adventureId: string; educationLevel: number; step: number; completedAt: string | null; attempts: number; correct: number };

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { ...(options?.body ? { "Content-Type": "application/json" } : {}), ...options?.headers },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "No se pudo conectar con Coco.");
  }
  return response.json() as Promise<T>;
}
export const post = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
