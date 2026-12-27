export async function synthesizeSpeech(text: string, language: "es-ES" | "en-US"): Promise<Buffer | null> {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) return null;
  if (!/^[a-z0-9-]+$/.test(region)) throw new Error("Invalid Speech region");
  const escaped = text.replace(/[<>&'"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]!);
  const voice = language === "en-US" ? "en-US-JennyNeural" : "es-ES-ElviraNeural";
  const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
    },
    body: `<speak version="1.0" xml:lang="${language}"><voice name="${voice}">${escaped}</voice></speak>`,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Speech service unavailable");
  return Buffer.from(await response.arrayBuffer());
}
