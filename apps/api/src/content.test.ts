import { describe, expect, it } from "vitest";
import { activitiesForLevel, adventures, isCorrect, publicActivity } from "./content.js";

describe("contenido por nivel", () => {
  it("ofrece actividades válidas y distintas para los tres niveles", () => {
    for (const adventure of adventures) {
      const levels = [1, 2, 3].map((level) => activitiesForLevel(adventure.id, level));
      expect(levels[0]).toHaveLength(adventure.activities.length);
      for (let i = 0; i < adventure.activities.length; i++) {
        expect(new Set(levels.map((activities) => JSON.stringify([activities[i].prompt, activities[i].options]))).size).toBeGreaterThan(1);
        for (const activities of levels) {
          const activity = activities[i];
          const answer = Array.isArray(activity.answer) ? activity.answer : [activity.answer];
          expect(answer.every((part) => activity.options.includes(part))).toBe(true);
          expect(isCorrect(activity, activity.answer)).toBe(true);
          expect(publicActivity(activity)).not.toHaveProperty("answer");
          expect(publicActivity(activity)).not.toHaveProperty("explanation");
        }
      }
    }
  });
  it("exige el orden correcto en las actividades de ordenar", () => {
    const activity = activitiesForLevel("pistas-palabras", 2)[1];
    expect(isCorrect(activity, [...activity.options])).toBe(false);
    expect(isCorrect(activity, ["Coco", "lee", "un", "libro"])).toBe(true);
  });
});
