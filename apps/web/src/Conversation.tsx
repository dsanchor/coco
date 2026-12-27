import { useEffect, useRef, useState } from "react";
import { api, type Activity } from "./api";
import { recognizeAnswer } from "./recognition";
import { stopSpeaking } from "./voice";

type Turn = { role: "child" | "coco"; text: string };
type Props = {
  gameId: string;
  activity: Activity;
  microphoneEnabled: boolean;
  voiceEnabled: boolean;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onSpeak: (text: string) => Promise<void>;
};

export function Conversation({ gameId, activity, microphoneEnabled, voiceEnabled, disabled, onBusyChange, onSpeak }: Props) {
  const [message, setMessage] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => {
    request.current?.abort();
    onBusyChange(false);
  }, [onBusyChange]);

  async function send(text: string, controller: AbortController) {
    const trimmed = text.trim().slice(0, 300);
    if (!trimmed) return;
    const result = await api<{ reply: string }>(`/game-sessions/${encodeURIComponent(gameId)}/conversation`, {
      method: "POST",
      signal: controller.signal,
      body: JSON.stringify({ activityId: activity.id, message: trimmed, history: turns.slice(-4) }),
    });
    if (controller.signal.aborted) return;
    setMessage("");
    setTurns((previous) => [...previous, { role: "child" as const, text: trimmed }, { role: "coco" as const, text: result.reply }].slice(-4));
    if (voiceEnabled) void onSpeak(result.reply);
  }

  async function run(mode: "text" | "voice") {
    if (busy || disabled || (mode === "text" && !message.trim())) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); onBusyChange(true); setError(""); stopSpeaking();
    try {
      const text = mode === "voice"
        ? await recognizeAnswer(gameId, activity.subject === "english" ? "en-US" : "es-ES", controller.signal)
        : message;
      if (!controller.signal.aborted) await send(text, controller);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) { setBusy(false); onBusyChange(false); }
    }
  }

  return <details className="conversation">
    <summary>💬 Hablar con Coco</summary>
    <p>Pregúntame por este reto. No escribas datos personales.</p>
    <div className="conversation-turns" aria-live="polite">
      {turns.map((turn, index) => <p key={index}><strong>{turn.role === "coco" ? "Coco" : "Tú"}:</strong> {turn.text}</p>)}
    </div>
    <form onSubmit={(event) => { event.preventDefault(); void run("text"); }}>
      <label htmlFor="conversation-message">Tu pregunta</label>
      <textarea id="conversation-message" value={message} maxLength={300} disabled={busy || disabled} onChange={(event) => setMessage(event.target.value)} />
      <div className="actions">
        <button className="button primary" disabled={busy || disabled || !message.trim()}>{busy ? "Un momento…" : "Preguntar"}</button>
        {microphoneEnabled && <button className="button secondary" type="button" disabled={busy || disabled} onClick={() => void run("voice")}>🎙️ Preguntar hablando</button>}
      </div>
    </form>
    {error && <p className="notice error" role="alert">{error}</p>}
  </details>;
}
