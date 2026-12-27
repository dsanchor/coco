import { z } from "zod";

export const activitySchema = z.object({
  id: z.string().min(1),
  type: z.enum(["multiple_choice", "math_visual", "ordering"]),
  subject: z.enum(["mathematics", "reading", "english", "science"]),
  prompt: z.string().min(1),
  instruction: z.string().optional(),
  visual: z.array(z.string()).optional(),
  options: z.array(z.string()).min(2),
  answer: z.union([z.string(), z.array(z.string()).min(1)]),
  hint: z.string().min(1),
  explanation: z.string().min(1),
});

export type Activity = z.infer<typeof activitySchema>;
export type PublicActivity = Omit<Activity, "answer" | "explanation">;

export const answerSchema = z.union([z.string().min(1).max(200), z.array(z.string().max(200)).min(1).max(20)]);
export const educationLevelSchema = z.number().int().min(1).max(3);
export const createProfileSchema = z.object({
  name: z.string().trim().min(1).max(24),
  educationLevel: educationLevelSchema.default(1),
});
export const voiceSchema = z.object({
  text: z.string().trim().min(1).max(400),
  language: z.enum(["es-ES", "en-US"]).default("es-ES"),
});
