import { afterEach, describe, expect, it, vi } from "vitest";
import { recognizeAnswer } from "./recognition";

const mocks = vi.hoisted(() => ({ close: vi.fn(), recognize: vi.fn() }));
vi.mock("microsoft-cognitiveservices-speech-sdk", () => ({
  SpeechConfig: { fromAuthorizationToken: () => ({}) },
  AudioConfig: { fromDefaultMicrophoneInput: () => ({}) },
  SpeechRecognizer: class {
    close = mocks.close;
    recognizeOnceAsync = mocks.recognize;
  },
  ResultReason: { RecognizedSpeech: 3 },
}));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("reconocimiento de respuesta", () => {
  it("obtiene un token temporal y devuelve la frase reconocida", async () => {
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ token: "test-token", region: "francecentral" }))));
    mocks.recognize.mockImplementation((callback: (result: object) => void) => callback({ reason: 3, text: "cinco" }));
    await expect(recognizeAnswer("game:test", "es-ES", new AbortController().signal)).resolves.toBe("cinco");
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it("cierra el reconocimiento si la persona cancela", async () => {
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ token: "test-token", region: "francecentral" }))));
    let started!: () => void;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    mocks.recognize.mockImplementation(() => started());
    const controller = new AbortController();
    const result = recognizeAnswer("game:test", "es-ES", controller.signal);
    await ready;
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.close).toHaveBeenCalledOnce();
  });
});
