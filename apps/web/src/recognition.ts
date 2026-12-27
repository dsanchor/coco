export async function recognizeAnswer(gameId: string, language: "es-ES" | "en-US", signal: AbortSignal): Promise<string> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este dispositivo no permite usar el micrófono.");
  const response = await fetch(`/api/game-sessions/${encodeURIComponent(gameId)}/voice-token`, {
    method: "POST",
    signal,
  });
  if (!response.ok) throw new Error("No se pudo activar el reconocimiento de voz.");
  const { token, region } = await response.json() as { token: string; region: string };
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  if (signal.aborted) throw new DOMException("Cancelado", "AbortError");
  const config = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  config.speechRecognitionLanguage = language;
  const audio = sdk.AudioConfig.fromDefaultMicrophoneInput();
  const recognizer = language === "en-US"
    ? sdk.SpeechRecognizer.FromConfig(config, sdk.AutoDetectSourceLanguageConfig.fromLanguages(["es-ES", "en-US"]), audio)
    : new sdk.SpeechRecognizer(config, audio);
  return new Promise((resolve, reject) => {
    let finished = false;
    function finish(error?: Error, text?: string) {
      if (finished) return;
      finished = true;
      signal.removeEventListener("abort", cancel);
      recognizer.close();
      if (error) reject(error); else resolve(text ?? "");
    }
    function cancel() { finish(new DOMException("Cancelado", "AbortError")); }
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) return cancel();
    try {
      recognizer.recognizeOnceAsync(
        (result) => {
          if (result.reason === sdk.ResultReason.RecognizedSpeech && result.text.trim()) finish(undefined, result.text);
          else finish(new Error("No he podido escuchar la respuesta. Puedes volver a intentarlo o tocar una opción."));
        },
        () => finish(new Error("No se pudo usar el micrófono. Comprueba los permisos e inténtalo otra vez.")),
      );
    } catch { finish(new Error("No se pudo usar el micrófono. Comprueba los permisos e inténtalo otra vez.")); }
  });
}
