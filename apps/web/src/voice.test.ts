import { afterEach, describe, expect, it, vi } from "vitest";
import { speak, stopSpeaking } from "./voice";

afterEach(() => { stopSpeaking(); vi.unstubAllGlobals(); });

describe("voz de Coco", () => {
  it("reproduce el audio de Azure sin recurrir a la voz del navegador", async () => {
    const play = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("Audio", class { onended = null; onerror = null; play = play; pause = vi.fn(); });
    vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: vi.fn() });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { status: 200 })));
    await expect(speak("Hola", "es-ES")).resolves.toBe(true);
    expect(play).toHaveBeenCalledOnce();
  });
  it("avisa si la voz neural no está disponible en vez de cambiar de voz", async () => {
    const browserSpeak = vi.fn();
    vi.stubGlobal("window", { speechSynthesis: { speak: browserSpeak } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    await expect(speak("Hola")).resolves.toBe(false);
    expect(browserSpeak).not.toHaveBeenCalled();
  });
});
