import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { iconGallery } from "@coco/contracts";
import { adventureVisibleForProfile, api, ApiError, post, routeStopIndex, type Activity, type Adventure, type AdventureDraft, type AdventureJob, type Feedback, type Game, type Profile, type Progress, type Subject, type World } from "./api";
import { speak, stopSpeaking } from "./voice";
import { recognizeAnswer } from "./recognition";
import { matchSpokenAnswer } from "./spoken-answer";
import { Conversation } from "./Conversation";

const cocoVariants = {
  scientist: { src: "/coco.png", alt: "Coco científica" },
  adventurer: { src: "/coco-adventurer.webp", alt: "Coco aventurera con mochila y brújula" },
  astronaut: { src: "/coco-astronaut.webp", alt: "Coco astronauta" },
  detective: { src: "/coco-detective.webp", alt: "Coco detective con lupa" },
  englishTeacher: { src: "/coco-english-teacher.webp", alt: "Coco profesora de inglés" },
} as const;
type CocoVariant = keyof typeof cocoVariants;
const cocoForSubject: Record<string, CocoVariant> = {
  mathematics: "adventurer",
  reading: "detective",
  english: "englishTeacher",
  science: "scientist",
};
const cocoForRoute: Record<string, CocoVariant> = {
  "rio-luminoso": "adventurer",
  "isla-vientos": "detective",
  "montana-arcoiris": "astronaut",
};
const profileKey = "coco-profile";
const parentJobKey = "coco-parent-adventure-job";

function useProfiles() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try { setProfiles(await api<Profile[]>("/profiles")); setError(""); }
    catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { profiles, refresh, error };
}
function Layout({ children, focused = false }: { children: React.ReactNode; focused?: boolean }) {
  return <div className={`app-shell${focused ? " focus-shell" : ""}`}><header className="topbar"><Link className="brand" to="/">CO<span>CO</span><small> ✦ aventuras</small></Link>{!focused && <nav><Link to="/perfiles">Cambiar jugador</Link><Link to="/familia">🔒 Familia</Link></nav>}</header>{children}{!focused && <footer>Hecho para explorar, imaginar y aprender ✨</footer>}</div>;
}
function Coco({ className = "", variant = "scientist" }: { className?: string; variant?: CocoVariant }) {
  return <img className={`coco ${className}`} src={cocoVariants[variant].src} alt={cocoVariants[variant].alt} />;
}
function ErrorNote({ error }: { error: string }) {
  return error ? <p className="notice error" role="alert">{error}</p> : null;
}
function Welcome() {
  return <Layout><main className="hero"><div className="hero-copy"><span className="eyebrow">✦ UN MUNDO POR DESCUBRIR ✦</span><h1>¡Hola! Soy <em>Coco</em></h1><p>¿Preparada para vivir una aventura? Vamos a jugar, descubrir y aprender algo nuevo.</p><Link className="button primary" to="/perfiles">¡Vamos a jugar! <span>→</span></Link><div className="hero-badges"><span>⭐ Grandes descubrimientos</span><span>💜 A tu ritmo</span></div></div><div className="hero-art"><div className="art-glow" /><Coco variant="astronaut" /><span className="float star">✦</span><span className="float planet">🪐</span><span className="float sparkle">✧</span></div></main></Layout>;
}
function Profiles() {
  const { profiles, error } = useProfiles();
  const navigate = useNavigate();
  function choose(id: string) { sessionStorage.setItem(profileKey, id); navigate("/mundos"); }
  return <Layout><main className="page"><div className="page-heading"><span className="eyebrow">¡LA AVENTURA TE ESPERA!</span><h1>¿Quién va a jugar?</h1><p>Elige tu exploradora o explorador.</p></div><ErrorNote error={error} /><div className="profile-grid">{profiles.map((profile, index) => <button className="profile-card" key={profile.id} onClick={() => choose(profile.id)}><span className={`avatar avatar-${index % 3}`}>{["🦊", "🐼", "🐨"][index % 3]}</span><strong>{profile.name}</strong><small>⭐ {profile.stars} estrellas</small></button>)}<Link className="profile-card add-profile" to="/familia"><span className="avatar">＋</span><strong>Crear perfil</strong><small>Con ayuda de un adulto</small></Link></div></main></Layout>;
}
function Worlds() {
  const { profiles } = useProfiles();
  const profile = profiles.find((item) => item.id === sessionStorage.getItem(profileKey));
  const [worlds, setWorlds] = useState<World[]>([]);
  const [adventures, setAdventures] = useState<Adventure[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { Promise.all([api<World[]>("/worlds"), api<Adventure[]>("/adventures")]).then(([w, a]) => { setWorlds(w); setAdventures(a); }).catch((e) => setError(e.message)); }, []);
  if (!sessionStorage.getItem(profileKey)) return <Profiles />;
  const visibleAdventures = adventures.filter((adventure) => adventureVisibleForProfile(adventure, profile));
  const journeys = visibleAdventures.filter((adventure) => adventure.route?.stops.length);
  const featured = journeys.find((adventure) => adventure.id === "rio-luminoso") ?? journeys[0];
  return <Layout><main className="page dashboard dashboard-shell">
    <aside className="dashboard-sidebar">
      <div className="sidebar-heading"><span>✦</span><div><strong>Mi universo</strong><small>Juega con Coco</small></div></div>
      <nav aria-label="Explorar Coco">
        <a href="#inicio"><span aria-hidden="true">🏠</span> Inicio</a>
        <a href="#viajes"><span aria-hidden="true">🧭</span> Viajes</a>
        <a href="#mundos"><span aria-hidden="true">🌈</span> Mundos</a>
        <Link to="/perfiles"><span aria-hidden="true">🦊</span> Jugadores</Link>
        <Link to="/familia"><span aria-hidden="true">🔒</span> Familia</Link>
      </nav>
      <div className="sidebar-message"><span aria-hidden="true">✨</span><strong>¡Cada paso cuenta!</strong><small>Explora a tu ritmo.</small></div>
    </aside>
    <div className="dashboard-content" id="inicio">
      <div className="dashboard-hello"><div><span className="eyebrow">✦ TU AVENTURA EMPIEZA AQUÍ</span><h1>¡Hola{profile ? `, ${profile.name}` : ""}!</h1><p>¿Qué descubriremos hoy?</p></div><div className="stats"><span>⚡ <b>{profile?.xp ?? 0}</b> XP</span><span>⭐ <b>{profile?.stars ?? 0}</b></span><span>🚀 Nivel <b>{Math.floor((profile?.xp ?? 0) / 100) + 1}</b></span></div></div>
      <ErrorNote error={error} />
      <div className="dashboard-highlights">
        {featured && <section className="featured"><div><span className="pill">✦ ¡NUEVOS VIAJES!</span><h2>¡La aventura nos espera!</h2><p>Descubre sus paradas y llega al gran reto final con Coco.</p><Link className="button light" to={`/aventura/${featured.id}`}>Explorar aventura →</Link></div><Coco variant="adventurer" /></section>}
        <section className="journey-list" aria-labelledby="journey-list-title"><span className="eyebrow">TU MAPA DE AVENTURAS</span><h2 id="journey-list-title">¿Adónde vamos?</h2><p>Elige un camino para descubrirlo con Coco.</p><div>{journeys.map((adventure) => <Link className="journey-list-item" key={adventure.id} to={`/aventura/${adventure.id}`}><span className={`journey-list-icon ${adventure.route!.color}`}>{adventure.route!.icon}</span><span><strong>{adventure.title}</strong><small>{adventure.route!.stops.length} paradas por explorar</small></span><span aria-hidden="true">→</span></Link>)}</div></section>
      </div>
      <section id="viajes" aria-labelledby="journeys-title">
        <div className="section-title"><div><span className="eyebrow">UN CAMINO LLENO DE SORPRESAS</span><h2 id="journeys-title">Elige tu viaje</h2></div></div>
        <div className="world-grid journey-grid">{journeys.map((adventure) => <Link key={adventure.id} className={`world-card route-card ${adventure.route!.color}`} to={`/aventura/${adventure.id}`}><div className="journey-art"><span className="world-icon">{adventure.route!.icon}</span><Coco variant={cocoForRoute[adventure.id] ?? "adventurer"} /></div><div className="journey-copy"><span className="journey-tag">✦ {adventure.route!.stops.length} PARADAS · GRAN RETO</span><h3>{adventure.title}</h3><p>{adventure.description}</p><span className="route-preview" aria-hidden="true">{adventure.route!.stops.map((stop) => stop.icon).join(" · ")}</span><span className="world-action">¡Comenzar el viaje! →</span></div></Link>)}</div>
      </section>
      <section id="mundos" aria-labelledby="worlds-title"><div className="section-title"><div><span className="eyebrow">ELIGE TU PRÓXIMA PARADA</span><h2 id="worlds-title">Explora los mundos</h2></div><span>¡Hay mucho por descubrir! ✨</span></div><div className="world-grid">{worlds.map((world) => { const adventure = visibleAdventures.find((item) => item.world === world.id); return adventure ? <Link key={world.id} className={`world-card subject-card ${world.color}`} to={`/aventura/${adventure.id}`}><span className="world-icon">{world.icon}</span>{world.id === "english" && <Coco variant="englishTeacher" />}<h3>{world.title}</h3><p>{world.description}</p><span className="world-action">¡Explorar! →</span></Link> : null; })}</div></section>
      {visibleAdventures.some((adventure) => adventure.id === "bosque") && <p className="short-adventure"><Link to="/aventura/bosque">🌳 ¿Un paseo cortito? Explora el bosque misterioso →</Link></p>}
    </div>
  </main></Layout>;
}
function RouteMap({ adventure, step, finished }: { adventure: Adventure; step: number; finished: boolean }) {
  const route = adventure.route!;
  const current = finished ? route.stops.length : routeStopIndex(route, step);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroll = scrollRef.current;
    const marker = scroll?.querySelector<HTMLElement>('[aria-current="step"]');
    if (scroll && marker) scroll.scrollTo({ left: Math.max(0, marker.offsetLeft - (scroll.clientWidth - marker.offsetWidth) / 2), behavior: "auto" });
  }, [current]);
  if (!route.stops.length) return null;
  return <section className="route-map" aria-label={`Camino de ${adventure.title}`}>
    <div className="route-map-heading"><div><span className="eyebrow">TU CAMINO</span><strong>{adventure.title}</strong></div><span>{finished ? "¡Viaje completado!" : `Parada ${current + 1} de ${route.stops.length}`}</span></div>
    <div className="route-scroll" ref={scrollRef}><div className="route-canvas" style={{ minWidth: Math.max(320, route.stops.length * 104) }}>
      <svg className="route-landscape" viewBox="0 0 1000 126" preserveAspectRatio="none" aria-hidden="true"><path className="route-hills" d="M0 92 Q90 30 180 95 Q260 52 330 95 Q430 24 530 95 Q640 48 710 95 Q800 20 890 95 Q950 68 1000 92 V126 H0 Z" /><path className="route-path" d="M83 29 C140 29 190 51 250 51 S355 29 417 29 S520 51 583 51 S685 29 750 29 S855 51 917 51" /></svg>
      <ol className="route-stops" style={{ gridTemplateColumns: `repeat(${route.stops.length}, minmax(0, 1fr))` }}>{route.stops.map((stop, index) => <li key={`${index}-${stop.name}`} className={`route-stop ${index < current ? "visited" : index === current ? "current" : "upcoming"}`} aria-current={index === current ? "step" : undefined}><span className="route-stop-icon" aria-hidden="true">{stop.icon}{index === current && <span className="route-marker">✦</span>}</span><span>{stop.name}</span><small>{index < current ? "✓ Visitada" : index === current ? "Aquí estás" : "Por descubrir"}</small></li>)}</ol>
    </div></div>
    {!finished && <p className="route-story">{route.stops[current].story}</p>}
  </section>;
}
function ActivityView({ activity, onAnswer, disabled }: { activity: Activity; onAnswer: (answer: string | string[]) => void; disabled: boolean }) {
  const [ordering, setOrdering] = useState<string[]>([]);
  useEffect(() => setOrdering([]), [activity.id]);
  if (activity.type === "ordering") return <><div className="order-answer" aria-live="polite">{ordering.length ? ordering.join(" ") : "Toca las palabras en orden..."}</div><div className="answers">{activity.options.map((option, i) => <button className="answer" key={`${option}-${i}`} disabled={disabled || ordering.includes(option)} onClick={() => setOrdering([...ordering, option])}>{option}</button>)}</div><div className="actions"><button className="button secondary" onClick={() => setOrdering([])}>Volver a empezar</button><button className="button primary" disabled={disabled || ordering.length !== activity.options.length} onClick={() => onAnswer(ordering)}>Comprobar</button></div></>;
  return <div className="answers">{activity.options.map((option, i) => <button className="answer" key={`${option}-${i}`} disabled={disabled} onClick={() => onAnswer(option)}>{option}</button>)}</div>;
}
function activityLanguage(activity: Activity): "es-ES" | "en-US" {
  return activity.subject === "english" && !/[¿¡áéíóúñ]/i.test(activity.prompt) && !/\b(significa|saluda|puedes|responder)\b/i.test(activity.prompt) ? "en-US" : "es-ES";
}
function activityNarration(activity: Activity): string {
  return `${activity.prompt} Opciones: ${activity.options.join(". ")}.`.slice(0, 400);
}
function AdventurePage() {
  const { id } = useParams();
  const profileId = sessionStorage.getItem(profileKey);
  const { profiles } = useProfiles();
  const profile = profiles.find((item) => item.id === profileId);
  const [game, setGame] = useState<Game | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adventure, setAdventure] = useState<Adventure | null>(null);
  const [voiceNotice, setVoiceNotice] = useState("");
  const [listening, setListening] = useState(false);
  const [conversationBusy, setConversationBusy] = useState(false);
  const recognition = useRef<AbortController | null>(null);
  const active = useRef(true);
  const playCoco = useCallback(async (text: string, language: "es-ES" | "en-US" = "es-ES") => {
    setVoiceNotice("");
    const showError = () => setVoiceNotice("No se pudo reproducir la voz de Coco. Pulsa «Escuchar» para intentarlo de nuevo.");
    if (!await speak(text, language, showError)) showError();
  }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setAdventure(null); setGame(null); setFeedback(null); setError("");
    api<Adventure[]>("/adventures", { signal: controller.signal }).then((items) => {
      const selected = items.find((item) => item.id === id);
      if (selected) setAdventure(selected);
      else setError("Esta aventura no está disponible.");
    }).catch((e) => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id]);
  useEffect(() => {
    if (!profileId || !profile || !adventure || adventure.id !== id) return;
    if (!adventureVisibleForProfile(adventure, profile)) {
      setError("Esta aventura no está disponible para tu nivel educativo."); setGame(null); return;
    }
    const controller = new AbortController();
    postGame();
    async function postGame() {
      try {
        const session = await api<Game>("/game-sessions", { method: "POST", body: JSON.stringify({ profileId, adventureId: id }), signal: controller.signal });
        if (!controller.signal.aborted) setGame(session);
      } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); }
    }
    return () => controller.abort();
  }, [profileId, profile?.id, profile?.educationLevel, adventure, id]);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    if (profile?.voiceEnabled && game?.activity) void playCoco(activityNarration(game.activity), activityLanguage(game.activity));
    return () => { stopSpeaking(); recognition.current?.abort(); recognition.current = null; };
  }, [game?.activity?.id, profile?.voiceEnabled, playCoco]);
  async function answer(value: string | string[]) {
    if (!game?.activity || busy) return;
    recognition.current?.abort(); recognition.current = null; setListening(false); stopSpeaking();
    setBusy(true); setError("");
    try {
      const response = await post<Feedback>(`/game-sessions/${game.id}/attempts`, { mutationId: crypto.randomUUID(), activityId: game.activity.id, answer: value });
      if (!active.current) return;
      setFeedback(response);
      if (profile?.voiceEnabled) {
        const selected = Array.isArray(value) ? value.join(" ") : value;
        void playCoco(`Has elegido ${selected}. ${response.correct ? "¡Genial!" : "¡Buen intento!"} ${response.message} ${response.hint ?? ""}`.slice(0, 400));
      }
    } catch (e) { if (active.current) setError((e as Error).message); }
    finally { if (active.current) setBusy(false); }
  }
  async function listen() {
    if (!game?.activity || listening || busy || feedback) return;
    stopSpeaking(); setVoiceNotice(""); setListening(true);
    const controller = new AbortController();
    recognition.current = controller;
    try {
      const text = await recognizeAnswer(game.id, game.activity.subject === "english" ? "en-US" : "es-ES", controller.signal);
      if (controller.signal.aborted) return;
      const matched = matchSpokenAnswer(text, game.activity);
      if (matched === null) setVoiceNotice("No he reconocido una de las opciones. Puedes repetirla o tocarla.");
      else await answer(matched);
    } catch (e) {
      if (!controller.signal.aborted) setVoiceNotice((e as Error).message);
    } finally {
      if (recognition.current === controller) recognition.current = null;
      if (!controller.signal.aborted) setListening(false);
    }
  }
  function next() { if (!game || !feedback) return; setGame({ ...game, step: feedback.step, activity: feedback.activity }); setFeedback(null); }
  async function restart() { if (!game) return; try { setGame(await post<Game>(`/game-sessions/${game.id}/restart`)); setFeedback(null); setError(""); } catch (e) { setError((e as Error).message); } }
  if (!profileId) return <Profiles />;
  if (profile && adventure && !adventureVisibleForProfile(adventure, profile)) return <Layout><main className="page"><ErrorNote error="Esta aventura no está disponible para tu nivel educativo." /><Link to="/mundos">Volver a los mundos</Link></main></Layout>;
  if (error && !game) return <Layout><main className="page"><ErrorNote error={error} /><Link to="/mundos">Volver a los mundos</Link></main></Layout>;
  if (!game) return <Layout><main className="page">Preparando tu aventura... ✨</main></Layout>;
  const finished = !game.activity || (feedback?.completed ?? false);
  return <Layout focused><main className="page game-page">
    <Link className="back" to="/mundos">← Volver a los mundos</Link>
    {adventure?.route && <RouteMap adventure={adventure} step={game.step} finished={finished} />}
    <div className="game-progress"><span>Tu aventura</span><strong>{Math.min(game.step + 1, game.total)} / {game.total}</strong><div className="progress-track"><div style={{ width: `${(game.step / game.total) * 100}%` }} /></div></div>
    {finished ? <div className="finish-card"><Coco variant="adventurer" /><div>
      <span className="eyebrow">¡AVENTURA COMPLETADA!</span><h1>¡Lo has conseguido! 🎉</h1><p>Tu curiosidad y tu esfuerzo te han llevado hasta el final. Si quieres, ahora puedes descansar un poquito.</p><div className="prize">⭐ ¡Una aventura para recordar!</div>
      {profile?.voiceEnabled && feedback && <button className="sound-button" onClick={() => void playCoco(feedback.message)}>🔊 Escuchar explicación</button>}
      {voiceNotice && <p className="voice-notice" role="status">{voiceNotice}</p>}<ErrorNote error={error} />
      <div className="actions"><Link className="button primary" to="/mundos">Seguir explorando →</Link><button className="button secondary" onClick={() => void restart()}>Volver a jugar</button></div>
    </div></div> : <div className="game-card">
      <div className="game-coco"><Coco variant={cocoForSubject[game.activity!.subject] ?? "adventurer"} /><div className="speech-bubble">¡Vamos paso a paso, tú puedes!</div></div>
      <div className="challenge">
        <span className="eyebrow">{adventure?.route && game.step === game.total - 1 ? "✦ GRAN RETO FINAL" : "✦ UN NUEVO RETO"}</span><h1>{game.activity!.prompt}</h1>
        {profile?.voiceEnabled && <button className="sound-button" disabled={listening || conversationBusy} onClick={() => void playCoco(feedback ? `${feedback.message} ${feedback.hint ?? ""}` : activityNarration(game.activity!), feedback ? "es-ES" : activityLanguage(game.activity!))}>🔊 {feedback ? "Escuchar explicación" : "Escuchar pregunta y opciones"}</button>}
        {game.activity!.visual && <div className="visual" aria-label="Pistas visuales">{game.activity!.visual.map((item, index) => <span key={index}>{item}</span>)}</div>}
        <ActivityView activity={game.activity!} onAnswer={answer} disabled={busy || !!feedback || conversationBusy || listening} />
        {profile?.voiceEnabled && profile.microphoneEnabled && !feedback && <button className="button secondary microphone-button" disabled={busy || conversationBusy} onClick={() => { if (listening) { recognition.current?.abort(); recognition.current = null; setListening(false); } else void listen(); }}>{listening ? "Dejar de escuchar" : "🎙️ Responder hablando"}</button>}
        {!feedback && <Conversation key={`${game.id}:${game.activity!.id}`} gameId={game.id} activity={game.activity!} microphoneEnabled={!!profile?.voiceEnabled && !!profile?.microphoneEnabled} voiceEnabled={!!profile?.voiceEnabled} disabled={busy || listening} onBusyChange={setConversationBusy} onSpeak={playCoco} />}
        <ErrorNote error={error} />{voiceNotice && <p className="voice-notice" role="status">{voiceNotice}</p>}
        {feedback && <div className={`feedback ${feedback.correct ? "correct" : "try-again"}`} role="status">
          <strong>{feedback.correct ? "¡Genial! 🌟" : "¡Buen intento! 💜"}</strong><p>{feedback.message} {feedback.hint}</p>
          {adventure?.route && feedback.correct && !feedback.completed && routeStopIndex(adventure.route, feedback.step) > routeStopIndex(adventure.route, game.step) && <p>¡Has llegado a una nueva parada! Puedes descansar y volver cuando quieras.</p>}
          {feedback.earned > 0 && <small>+{feedback.earned} XP por tu esfuerzo</small>}
          <button className="button primary" onClick={next}>{feedback.correct ? "Continuar →" : "Intentarlo otra vez"}</button>
        </div>}
      </div>
    </div>}
  </main></Layout>;
}
const subjectLabels: Record<Subject, string> = { mathematics: "Matemáticas", reading: "Lectura", english: "Inglés", science: "Ciencias" };
const galleryCategoryLabels: Record<string, string> = { aventura: "Aventura", paisajes: "Paisajes", investigacion: "Investigación", juegos: "Juegos infantiles", naturaleza: "Naturaleza", aprendizaje: "Aprendizaje" };

function IconGallery() {
  const [category, setCategory] = useState("");
  const categories = [...new Set(iconGallery.map((item) => item.category))];
  return <details className="icon-gallery">
    <summary>Galería de iconos para imaginar tu aventura</summary>
    <p id="gallery-help">Referencia visual: Coco elige los iconos de la ruta al generar la aventura.</p>
    <label htmlFor="icon-category">Categoría de iconos</label>
    <select id="icon-category" value={category} onChange={(event) => setCategory(event.target.value)} aria-describedby="gallery-help">
      <option value="">Todas las categorías</option>
      {categories.map((value) => <option key={value} value={value}>{galleryCategoryLabels[value] ?? value}</option>)}
    </select>
    {categories.filter((value) => !category || category === value).map((value) => <section key={value} aria-label={galleryCategoryLabels[value] ?? value}>
      <h3>{galleryCategoryLabels[value] ?? value}</h3>
      <ul className="icon-gallery-grid">{iconGallery.filter((item) => item.category === value).map((item) => <li key={item.id}><span aria-hidden="true">{item.icon}</span><span>{item.label}</span></li>)}</ul>
    </section>)}
  </details>;
}

function ParentDrafts({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [theme, setTheme] = useState("");
  const [educationLevel, setEducationLevel] = useState(1);
  const [subjects, setSubjects] = useState<Subject[]>(["mathematics", "reading", "english", "science"]);
  const [perSubject, setPerSubject] = useState(5);
  const [drafts, setDrafts] = useState<AdventureDraft[]>([]);
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(() => sessionStorage.getItem(parentJobKey));
  const [jobStatus, setJobStatus] = useState<AdventureJob["status"]>("queued");
  const [publishing, setPublishing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requests = useRef<AbortController | null>(null);
  const generating = submitting || jobId !== null;
  const busy = loading || generating || publishing !== null;
  const handleError = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onSessionExpired();
    else setError((e as Error).message);
  }, [onSessionExpired]);
  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const pending = await api<AdventureDraft[]>("/parent/adventure-drafts", { signal });
      if (!signal.aborted) setDrafts(pending);
    } catch (e) { if (!signal.aborted) handleError(e); }
    finally { if (!signal.aborted) setLoading(false); }
  }, [handleError]);
  useEffect(() => {
    const controller = new AbortController();
    requests.current = controller;
    void load(controller.signal);
    return () => { controller.abort(); requests.current = null; };
  }, [load]);
  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const job = await api<AdventureJob>(`/parent/adventure-jobs/${encodeURIComponent(jobId!)}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setError(""); setJobStatus(job.status);
        if (job.status === "succeeded") {
          sessionStorage.removeItem(parentJobKey);
          setLoading(true);
          setJobId(null);
          setNotice("Borrador generado. Revisa su narrativa, retos y soluciones antes de publicarlo.");
          if (requests.current) void load(requests.current.signal);
          return;
        }
        if (job.status === "failed") {
          sessionStorage.removeItem(parentJobKey);
          setJobId(null);
          setError(job.error || "No se pudo generar la aventura. Puedes intentarlo de nuevo.");
          return;
        }
      } catch (e) {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) { onSessionExpired(); return; }
        if (e instanceof ApiError && e.status === 404) { sessionStorage.removeItem(parentJobKey); setJobId(null); setError("No se encontró la generación. Puedes intentarlo de nuevo."); return; }
        setError("No se pudo consultar la generación. Volveremos a intentarlo.");
      }
      timer = setTimeout(() => void poll(), 3000);
    }
    timer = setTimeout(() => void poll(), 3000);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [jobId, load, onSessionExpired]);
  async function generate(event: React.FormEvent) {
    event.preventDefault();
    const signal = requests.current?.signal;
    if (busy || !signal || theme.trim().length < 3 || !subjects.length) return;
    setSubmitting(true); setError(""); setNotice("");
    try {
      const job = await api<AdventureJob>("/parent/adventure-jobs", { method: "POST", body: JSON.stringify({ educationLevel, subjects, theme: theme.trim(), perSubject }), signal });
      if (signal.aborted) return;
      sessionStorage.setItem(parentJobKey, job.id);
      setJobStatus(job.status); setJobId(job.id);
    } catch (e) { if (!signal.aborted) handleError(e); }
    finally { if (!signal.aborted) setSubmitting(false); }
  }
  async function publish(draft: AdventureDraft) {
    const signal = requests.current?.signal;
    if (busy || !reviewed[draft.id] || !signal) return;
    setPublishing(draft.id); setError(""); setNotice("");
    try {
      await api(`/parent/adventure-drafts/${encodeURIComponent(draft.id)}/publish`, { method: "POST", body: JSON.stringify({ reviewed: true }), signal });
      if (signal.aborted) return;
      setDrafts((pending) => pending.filter((item) => item.id !== draft.id));
      setNotice(`«${draft.title}» publicada para perfiles de nivel ${draft.educationLevel}.`);
    } catch (e) { if (!signal.aborted) handleError(e); }
    finally { if (!signal.aborted) setPublishing(null); }
  }
  return <section className="panel draft-panel" aria-labelledby="draft-generator-title">
    <div className="draft-heading"><div><span className="eyebrow">IMAGINA CON COCO</span><h2 id="draft-generator-title">Crear una aventura</h2><p>Genera un borrador privado. Solo se verá en los mundos infantiles cuando un adulto lo revise y publique.</p></div><Coco variant="adventurer" /></div>
    <form onSubmit={(event) => void generate(event)} aria-busy={generating}>
      <fieldset className="draft-controls" disabled={busy}>
        <legend>Personaliza la aventura</legend>
        <label htmlFor="adventure-theme">Tema de la aventura</label>
        <input id="adventure-theme" value={theme} onChange={(event) => setTheme(event.target.value)} placeholder="Por ejemplo, una expedición entre dinosaurios" minLength={3} maxLength={120} required />
        <p className="level-help">Describe el tema sin incluir nombres ni otros datos personales.</p>
        <div className="draft-selects"><div><label htmlFor="adventure-level">Nivel de la aventura</label><select id="adventure-level" value={educationLevel} onChange={(event) => setEducationLevel(Number(event.target.value))}><option value={1}>1 · Inicial (4–5 años)</option><option value={2}>2 · Explorador (6–7 años)</option><option value={3}>3 · Aventurero (8–9 años)</option></select></div>
          <div><label htmlFor="per-subject">Retos por materia</label><select id="per-subject" value={perSubject} onChange={(event) => setPerSubject(Number(event.target.value))}><option value={5}>5 retos</option><option value={10}>10 retos</option></select></div></div>
        <fieldset className="draft-subjects"><legend>Materias (elige al menos una)</legend>{(Object.keys(subjectLabels) as Subject[]).map((subject) => <label key={subject}><input type="checkbox" checked={subjects.includes(subject)} onChange={(event) => setSubjects((previous) => event.target.checked ? [...previous, subject] : previous.filter((value) => value !== subject))} /><span>{subjectLabels[subject]}</span></label>)}</fieldset>
        <p className="level-help">{subjects.length * perSubject} retos y un gran reto final · Solo para perfiles del mismo nivel educativo.</p>
        <button className="button primary" disabled={theme.trim().length < 3 || !subjects.length}>{generating ? "Generando aventura…" : "Generar aventura"}</button>
      </fieldset>
    </form>
    <IconGallery />
    <ErrorNote error={error} />
    <p className="draft-status" role="status">{generating ? (jobStatus === "queued" ? "Tu aventura está en cola. Puede tardar varios minutos; puedes volver más tarde y actualizar los borradores." : "Coco está preparando tu aventura. Puede tardar varios minutos; puedes volver más tarde y actualizar los borradores.") : publishing ? "Publicando aventura…" : notice}</p>
    <div className="panel-heading"><h2 id="pending-drafts-title">Borradores pendientes</h2><button className="text-button" disabled={busy} onClick={() => { if (requests.current) void load(requests.current.signal); }}>Actualizar borradores</button></div>
    <div aria-labelledby="pending-drafts-title" aria-busy={loading}>
      {loading ? <p role="status">Cargando borradores…</p> : !drafts.length && <p>No hay borradores pendientes.</p>}
      {drafts.map((draft) => <article className="draft-card" key={draft.id} aria-label={`Borrador: ${draft.title}`}>
        <h3><span aria-hidden="true">{draft.route.icon}</span> {draft.title}</h3>
        <p>{draft.description}</p>
        <p className="level-help">Nivel {draft.educationLevel} · {draft.subjects.map((subject) => subjectLabels[subject] ?? subject).join(", ")} · {draft.activities.length} retos</p>
        <details><summary>Revisar narrativa, paradas, retos y soluciones</summary>
          <h4>Paradas de la aventura</h4>
          <ol className="draft-stops">{draft.route.stops.map((stop, index) => <li key={index}><strong><span aria-hidden="true">{stop.icon}</span> {stop.name}</strong><p>{stop.story}</p>{stop.startStep !== undefined && <small>Desde el reto {stop.startStep + 1}</small>}</li>)}</ol>
          <h4>Retos y soluciones · Solo para adultos</h4>
          <ol className="draft-activities">{draft.activities.map((activity, index) => <li key={`${index}-${activity.id}`}><span className="eyebrow">{subjectLabels[activity.subject as Subject] ?? activity.subject}</span><h5>{activity.prompt}</h5>{activity.visual?.length ? <p aria-label="Pistas visuales">{activity.visual.join(" ")}</p> : null}<p>Opciones: {activity.options.join(" · ")}</p><p className="draft-solution"><strong>Solución:</strong> {Array.isArray(activity.answer) ? activity.answer.join(" → ") : activity.answer}</p><p><strong>Explicación:</strong> {activity.explanation}</p><p><strong>Pista:</strong> {activity.hint}</p></li>)}</ol>
          <label className="draft-review"><input type="checkbox" checked={!!reviewed[draft.id]} disabled={busy} onChange={(event) => setReviewed((previous) => ({ ...previous, [draft.id]: event.target.checked }))} /><span>He revisado la narrativa, los retos y las soluciones.</span></label>
          <button className="button primary" disabled={busy || !reviewed[draft.id]} onClick={() => void publish(draft)}>{publishing === draft.id ? "Publicando…" : "Publicar aventura"}</button>
        </details>
      </article>)}
    </div>
  </section>;
}
function Parent() {
  const { profiles, refresh, error: profileError } = useProfiles();
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [educationLevel, setEducationLevel] = useState(1);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<Record<string, Progress[]>>({});
  const [parentBusy, setParentBusy] = useState(false);
  const sessionExpired = useCallback(() => { setUnlocked(false); setPin(""); setError("La sesión parental ha caducado. Desbloquea el panel de nuevo para retomar la generación."); }, []);
  useEffect(() => { api<{ parent: boolean }>("/session").then((value) => setUnlocked(value.parent)).catch((e) => setError(e.message)); }, []);
  useEffect(() => { if (!unlocked) return; Promise.all(profiles.map(async (p) => [p.id, await api<Progress[]>(`/profiles/${p.id}/progress`)] as const)).then((entries) => setProgress(Object.fromEntries(entries))).catch((e) => setError(e.message)); }, [profiles, unlocked]);
  async function unlock(event: React.FormEvent) { event.preventDefault(); if (parentBusy) return; setParentBusy(true); try { await post("/parent/unlock", { pin }); setPin(""); setUnlocked(true); setError(""); } catch (e) { setError((e as Error).message); } finally { setParentBusy(false); } }
  async function create(event: React.FormEvent) { event.preventDefault(); try { await post("/profiles", { name, educationLevel }); setName(""); await refresh(); setError(""); } catch (e) { setError((e as Error).message); } }
  async function toggle(profile: Profile) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ voiceEnabled: !profile.voiceEnabled }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function toggleMicrophone(profile: Profile) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ microphoneEnabled: !profile.microphoneEnabled }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function toggleConversation(profile: Profile) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ cloudConversationEnabled: !profile.cloudConversationEnabled }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function changeLevel(profile: Profile, level: number) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ educationLevel: level }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function lock() { if (parentBusy) return; setParentBusy(true); try { await post("/parent/lock"); setUnlocked(false); setError(""); } catch (e) { setError((e as Error).message); } finally { setParentBusy(false); } }
  return <Layout><main className="page family-page">
    <Link className="back" to="/perfiles">← Volver</Link>
    <div className="page-heading"><span className="eyebrow">UN ESPACIO PARA MAYORES</span><h1>Rincón de familia 🔒</h1><p>Configura los perfiles y acompaña sus descubrimientos.</p></div>
    <ErrorNote error={error || profileError} />
    {!unlocked ? <form className="panel compact" onSubmit={unlock} aria-busy={parentBusy}>
      <label htmlFor="pin">PIN parental</label><input id="pin" inputMode="numeric" type="password" autoComplete="off" minLength={6} maxLength={12} value={pin} onChange={(e) => setPin(e.target.value)} disabled={parentBusy} required /><button className="button primary" disabled={parentBusy}>{parentBusy ? "Desbloqueando…" : "Desbloquear"}</button>
    </form> : <>
      <div className="panel">
        <div className="panel-heading"><h2>Perfiles</h2><button className="text-button" disabled={parentBusy} onClick={() => void lock()}>{parentBusy ? "Bloqueando…" : "Bloquear panel"}</button></div>
        <p className="level-help">Las edades son orientativas: elige el nivel que mejor se adapte. No guardamos fechas de nacimiento.</p>
        <p className="level-help">El micrófono solo se usa al pulsar los botones de voz. El audio se envía a Azure Speech. La charla usa respuestas locales salvo que actives la IA y el servicio de moderación esté configurado; entonces el texto y las últimas intervenciones se envían a Azure. No incluyáis datos personales.</p>
        <form className="create-form" onSubmit={create}><label htmlFor="name">Nuevo perfil</label><input id="name" maxLength={24} placeholder="Nombre o apodo" value={name} onChange={(e) => setName(e.target.value)} required /><label htmlFor="new-level">Nivel educativo</label><select id="new-level" value={educationLevel} onChange={(e) => setEducationLevel(Number(e.target.value))}><option value={1}>Inicial · aprox. 4–5 años</option><option value={2}>Explorador · aprox. 6–7 años</option><option value={3}>Aventurero · aprox. 8–9 años</option></select><button className="button primary">Añadir</button></form>
        {profiles.map((profile) => <div className="family-profile" key={profile.id}><div><strong>{profile.name}</strong><p>⚡ {profile.xp} XP · ⭐ {profile.stars} estrellas · {progress[profile.id]?.filter((p) => p.completedAt).length ?? 0} aventuras completadas</p><label htmlFor={`level-${profile.id}`}>Nivel educativo </label><select id={`level-${profile.id}`} value={profile.educationLevel} onChange={(e) => void changeLevel(profile, Number(e.target.value))}><option value={1}>Inicial · aprox. 4–5 años</option><option value={2}>Explorador · aprox. 6–7 años</option><option value={3}>Aventurero · aprox. 8–9 años</option></select></div><div className="family-voice-actions"><button className="button secondary" onClick={() => void toggle(profile)}>Voz: {profile.voiceEnabled ? "activada" : "desactivada"}</button><button className="button secondary" disabled={!profile.voiceEnabled && !profile.microphoneEnabled} onClick={() => void toggleMicrophone(profile)}>Micrófono: {profile.microphoneEnabled ? "activado" : "desactivado"}</button><button className="button secondary" onClick={() => void toggleConversation(profile)}>IA para conversar: {profile.cloudConversationEnabled ? "permitida" : "desactivada"}</button></div></div>)}
      </div>
      <ParentDrafts onSessionExpired={sessionExpired} />
    </>}
  </main></Layout>;
}

export default function App() {
  return <Routes><Route path="/" element={<Welcome />} /><Route path="/perfiles" element={<Profiles />} /><Route path="/mundos" element={<Worlds />} /><Route path="/aventura/:id" element={<AdventurePage />} /><Route path="/familia" element={<Parent />} /><Route path="*" element={<Welcome />} /></Routes>;
}
