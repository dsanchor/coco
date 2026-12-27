import { afterEach, describe, expect, it, vi } from "vitest";
import { adventureVisibleForProfile, api, post, routeStopIndex, type Adventure, type AdventureRoute, type Profile } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("cliente de API", () => {
  it("envía JSON a rutas relativas y devuelve el resultado", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "one" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(post("/profiles", { name: "Ejemplo" })).resolves.toEqual({ id: "one" });
    expect(fetchMock).toHaveBeenCalledWith("/api/profiles", expect.objectContaining({ method: "POST", body: '{"name":"Ejemplo"}' }));
  });

  describe("aventuras publicadas", () => {
    const profile: Profile = { id: "child", name: "Coco", xp: 0, stars: 0, voiceEnabled: false, educationLevel: 2 };
    const adventure: Adventure = { id: "journey", world: "mixed", title: "Viaje", description: "Una ruta", length: 10 };
    it("conserva aventuras anteriores y limita las generadas al nivel del perfil", () => {
      expect(adventureVisibleForProfile(adventure)).toBe(true);
      expect(adventureVisibleForProfile({ ...adventure, educationLevel: 2 }, profile)).toBe(true);
      expect(adventureVisibleForProfile({ ...adventure, educationLevel: 1 }, profile)).toBe(false);
      expect(adventureVisibleForProfile({ ...adventure, educationLevel: 2 })).toBe(false);
    });
    it("usa startStep para paradas de longitud variable y conserva rutas antiguas", () => {
      const stop = { name: "Parada", icon: "🧭", story: "Explora" };
      const route: AdventureRoute = { icon: "🧭", color: "mint", stops: [0, 5, 15].map((startStep) => ({ ...stop, startStep })) };
      expect([0, 4, 5, 14, 15, 30].map((step) => routeStopIndex(route, step))).toEqual([0, 0, 1, 1, 2, 2]);
      const legacy = { ...route, stops: [stop, stop, stop] };
      expect([0, 3, 4, 7, 8, 30].map((step) => routeStopIndex(legacy, step))).toEqual([0, 0, 1, 1, 2, 2]);
      expect(routeStopIndex({ ...route, stops: [] }, 0)).toBe(-1);
      expect(routeStopIndex({ ...route, stops: [{ ...stop, startStep: 0 }, stop, { ...stop, startStep: 10 }] }, 9)).toBe(1);
    });
  });
  it("muestra el error devuelto por la API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "PIN incorrecto" }), { status: 401 })));
    await expect(api("/profiles")).rejects.toThrow("PIN incorrecto");
  });
});
