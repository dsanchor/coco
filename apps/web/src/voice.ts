let current: { controller: AbortController; audio?: HTMLAudioElement; url?: string } | undefined;

export function stopSpeaking() {
  const previous = current;
  current = undefined;
  previous?.controller.abort();
  previous?.audio?.pause();
  if (previous?.url) URL.revokeObjectURL(previous.url);
}

export async function speak(text: string, language: "es-ES" | "en-US" = "es-ES", onPlaybackError?: () => void): Promise<boolean> {
  stopSpeaking();
  const request: NonNullable<typeof current> = { controller: new AbortController() };
  current = request;
  try {
    const response = await fetch("/api/voice/synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language }),
      signal: request.controller.signal,
    });
    if (!response.ok) throw new Error("Voice unavailable");
    const blob = await response.blob();
    if (current !== request) return true;
    request.url = URL.createObjectURL(blob);
    request.audio = new Audio(request.url);
    request.audio.onended = () => { if (current === request) stopSpeaking(); };
    request.audio.onerror = () => { if (current === request) { stopSpeaking(); onPlaybackError?.(); } };
    await request.audio.play();
    return true;
  } catch {
    if (current !== request) return true;
    stopSpeaking();
    return false;
  }
}
