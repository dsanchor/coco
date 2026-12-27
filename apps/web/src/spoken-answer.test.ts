import { describe, expect, it } from "vitest";
import type { Activity } from "./api";
import { matchSpokenAnswer } from "./spoken-answer";

const activity: Activity = { id: "test", type: "multiple_choice", subject: "mathematics", prompt: "¿Cuánto es?", options: ["4", "5", "6"], hint: "" };

describe("respuestas habladas", () => {
  it("relaciona números pronunciados en español e inglés con una opción", () => {
    expect(matchSpokenAnswer("La respuesta es cinco.", activity)).toBe("5");
    expect(matchSpokenAnswer("Five", activity)).toBe("5");
  });
  it("no adivina respuestas ambiguas o distintas de las opciones", () => {
    expect(matchSpokenAnswer("No es cinco", activity)).toBeNull();
    expect(matchSpokenAnswer("siete", activity)).toBeNull();
    expect(matchSpokenAnswer("cinco", { ...activity, options: ["5", "cinco"] })).toBeNull();
  });
  it("reconoce frases ordenadas sin cambiar el orden hablado", () => {
    const ordering: Activity = { ...activity, type: "ordering", options: ["juega", "Coco", "feliz"] };
    expect(matchSpokenAnswer("Coco juega feliz.", ordering)).toEqual(["Coco", "juega", "feliz"]);
    expect(matchSpokenAnswer("Coco feliz", ordering)).toBeNull();
  });
});
