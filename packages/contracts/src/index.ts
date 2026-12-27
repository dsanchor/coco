import { z } from "zod";

export { iconGallery, type GalleryIcon, type IconCategory } from "./icon-gallery.js";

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

export const adventureDraftRequestSchema = z.object({
  educationLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  subjects: z.array(z.enum(["mathematics", "reading", "english", "science"])).min(1).max(4)
    .refine((subjects) => new Set(subjects).size === subjects.length),
  theme: z.string().trim().min(3).max(120).regex(/^[\p{L}\p{N}\s.,¡!¿?()'-]+$/u),
  perSubject: z.union([z.literal(5), z.literal(10)]),
}).strict();
export const publishAdventureDraftSchema = z.object({ reviewed: z.literal(true) }).strict();
export type AdventureDraftRequest = z.infer<typeof adventureDraftRequestSchema>;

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

export const conversationSchema = z.object({
  activityId: z.string().min(1).max(100),
  message: z.string().trim().min(1).max(300),
  history: z.array(z.object({
    role: z.enum(["child", "coco"]),
    text: z.string().trim().min(1).max(300),
  })).max(4).default([]),
});
