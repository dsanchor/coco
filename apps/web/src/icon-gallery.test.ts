import { describe, expect, it } from "vitest";
import { iconGallery } from "@coco/contracts";

describe("galería de iconos", () => {
  it("ofrece referencias únicas y etiquetadas para generar y mostrar aventuras", () => {
    expect(new Set(iconGallery.map((item) => item.id)).size).toBe(iconGallery.length);
    expect(new Set(iconGallery.map((item) => item.icon)).size).toBe(iconGallery.length);
    expect(iconGallery.every((item) => item.id && item.label && item.icon && item.category)).toBe(true);
    expect(new Set(iconGallery.map((item) => item.category))).toEqual(new Set([
      "aventura", "paisajes", "investigacion", "juegos", "naturaleza", "aprendizaje",
    ]));
  });
});
