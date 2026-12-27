import { afterEach, describe, expect, it, vi } from "vitest";
import { activitiesForLevel } from "./content.js";
import { converse } from "./conversation.js";

const activity = activitiesForLevel("bosque", 1)[0];
const context = { activity, educationLevel: 1, message: "¿Me ayudas?", history: [] };
const safe = () => new Response(JSON.stringify({ categoriesAnalysis: ["Hate", "SelfHarm", "Sexual", "Violence"].map((category) => ({ category, severity: 0 })) }), { status: 200 });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("conversación contextual", () => {
  it("usa una pista local sin enviar datos si la IA no está autorizada", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await converse(context, false)).toEqual({ reply: expect.stringContaining(activity.hint), source: "local" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("evita enviar mensajes con datos personales", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await converse({ ...context, message: "mi teléfono es 123456789" }, true)).source).toBe("safety");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("remite a una persona adulta ante una señal de peligro", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await converse({ ...context, message: "Alguien me pega" }, true);
    expect(result.source).toBe("safety");
    expect(result.reply).toContain("persona adulta");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("modera entrada y salida y omite del historial los datos personales", async () => {
    vi.stubEnv("AZURE_FOUNDRY_ENDPOINT", "https://example.openai.azure.com");
    vi.stubEnv("AZURE_FOUNDRY_DEPLOYMENT", "test-model");
    vi.stubEnv("AZURE_FOUNDRY_KEY", "test-key");
    vi.stubEnv("AZURE_CONTENT_SAFETY_ENDPOINT", "https://example.cognitiveservices.azure.com");
    vi.stubEnv("AZURE_CONTENT_SAFETY_KEY", "test-key");
    const fetch = vi.fn()
      .mockResolvedValueOnce(safe())
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: "Cuenta una por una." }) } }] }), { status: 200 }))
      .mockResolvedValueOnce(safe());
    vi.stubGlobal("fetch", fetch);
    const result = await converse({ ...context, history: [{ role: "child", text: "mi teléfono es 123456789" }, { role: "coco", text: "Sigamos jugando" }] }, true);
    expect(result).toEqual({ reply: "Cuenta una por una.", source: "azure" });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(fetch.mock.calls)).not.toContain("123456789");
  });
  it("vuelve a la respuesta local si la moderación no está disponible", async () => {
    vi.stubEnv("AZURE_FOUNDRY_ENDPOINT", "https://example.openai.azure.com");
    vi.stubEnv("AZURE_FOUNDRY_DEPLOYMENT", "test-model");
    vi.stubEnv("AZURE_FOUNDRY_KEY", "test-key");
    vi.stubEnv("AZURE_CONTENT_SAFETY_ENDPOINT", "https://example.cognitiveservices.azure.com");
    vi.stubEnv("AZURE_CONTENT_SAFETY_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect((await converse(context, true)).source).toBe("local");
  });
});
