import { afterEach, describe, expect, it, vi } from "vitest";
import { api, post } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("cliente de API", () => {
  it("envía JSON a rutas relativas y devuelve el resultado", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "one" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(post("/profiles", { name: "Ejemplo" })).resolves.toEqual({ id: "one" });
    expect(fetchMock).toHaveBeenCalledWith("/api/profiles", expect.objectContaining({ method: "POST", body: '{"name":"Ejemplo"}' }));
  });
  it("muestra el error devuelto por la API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "PIN incorrecto" }), { status: 401 })));
    await expect(api("/profiles")).rejects.toThrow("PIN incorrecto");
  });
});
