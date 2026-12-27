import { afterEach, describe, expect, it, vi } from "vitest";
import { synthesizeSpeech } from "./voice.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("adaptador de voz", () => {
  it("permite funcionar sin proveedor configurado", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "");
    vi.stubEnv("AZURE_SPEECH_REGION", "");
    await expect(synthesizeSpeech("Hola", "es-ES")).resolves.toBeNull();
  });
  it("escapa el texto al solicitar narración y no devuelve la clave al cliente", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "fake-test-key");
    vi.stubEnv("AZURE_SPEECH_REGION", "westeurope");
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(synthesizeSpeech("<Coco & friends>", "en-US")).resolves.toEqual(Buffer.from([1, 2, 3]));
    const body = fetchMock.mock.calls[0][1].body as string;
    expect(body).toContain("&lt;Coco &amp; friends&gt;");
    expect(body).toContain("es-ES-XimenaMultilingualNeural");
    expect(body).toContain('<lang xml:lang="en-US">');
    expect(body).not.toContain("fake-test-key");
  });
  it("mantiene la misma voz para el español", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "fake-test-key");
    vi.stubEnv("AZURE_SPEECH_REGION", "francecentral");
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await synthesizeSpeech("Hola", "es-ES");
    expect(fetchMock.mock.calls[0][1].body).toContain('name="es-ES-XimenaMultilingualNeural"');
    expect(fetchMock.mock.calls[0][1].body).toContain('<lang xml:lang="es-ES">');
  });
});
