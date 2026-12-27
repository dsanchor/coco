import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, post, type Activity, type Adventure, type Feedback, type Game, type Profile, type Progress, type World } from "./api";
import { speak, stopSpeaking } from "./voice";
import { recognizeAnswer } from "./recognition";
import { matchSpokenAnswer } from "./spoken-answer";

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
  const journeys = adventures.filter((adventure) => adventure.route);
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
        <section className="featured"><div><span className="pill">✦ ¡NUEVOS VIAJES!</span><h2>¡La aventura nos espera!</h2><p>Recorre el río, descubre sus paradas y llega al gran reto final con Coco.</p><Link className="button light" to="/aventura/rio-luminoso">Explorar aventura →</Link></div><Coco variant="adventurer" /></section>
        <section className="journey-list" aria-labelledby="journey-list-title"><span className="eyebrow">TU MAPA DE AVENTURAS</span><h2 id="journey-list-title">¿Adónde vamos?</h2><p>Elige un camino para descubrirlo con Coco.</p><div>{journeys.map((adventure) => <Link className="journey-list-item" key={adventure.id} to={`/aventura/${adventure.id}`}><span className={`journey-list-icon ${adventure.route!.color}`}>{adventure.route!.icon}</span><span><strong>{adventure.title}</strong><small>{adventure.route!.stops.length} paradas por explorar</small></span><span aria-hidden="true">→</span></Link>)}</div></section>
      </div>
      <section id="viajes" aria-labelledby="journeys-title">
        <div className="section-title"><div><span className="eyebrow">UN CAMINO LLENO DE SORPRESAS</span><h2 id="journeys-title">Elige tu viaje</h2></div></div>
        <div className="world-grid journey-grid">{journeys.map((adventure) => <Link key={adventure.id} className={`world-card route-card ${adventure.route!.color}`} to={`/aventura/${adventure.id}`}><div className="journey-art"><span className="world-icon">{adventure.route!.icon}</span><Coco variant={cocoForRoute[adventure.id] ?? "adventurer"} /></div><div className="journey-copy"><span className="journey-tag">✦ {adventure.route!.stops.length} PARADAS · GRAN RETO</span><h3>{adventure.title}</h3><p>{adventure.description}</p><span className="route-preview" aria-hidden="true">{adventure.route!.stops.map((stop) => stop.icon).join(" · ")}</span><span className="world-action">¡Comenzar el viaje! →</span></div></Link>)}</div>
      </section>
      <section id="mundos" aria-labelledby="worlds-title"><div className="section-title"><div><span className="eyebrow">ELIGE TU PRÓXIMA PARADA</span><h2 id="worlds-title">Explora los mundos</h2></div><span>¡Hay mucho por descubrir! ✨</span></div><div className="world-grid">{worlds.map((world) => { const adventure = adventures.find((item) => item.world === world.id); return <Link key={world.id} className={`world-card subject-card ${world.color}`} to={`/aventura/${adventure?.id ?? ""}`}><span className="world-icon">{world.icon}</span>{world.id === "english" && <Coco variant="englishTeacher" />}<h3>{world.title}</h3><p>{world.description}</p><span className="world-action">¡Explorar! →</span></Link>; })}</div></section>
      <p className="short-adventure"><Link to="/aventura/bosque">🌳 ¿Un paseo cortito? Explora el bosque misterioso →</Link></p>
    </div>
  </main></Layout>;
}
function RouteMap({ adventure, step, finished }: { adventure: Adventure; step: number; finished: boolean }) {
  const route = adventure.route!;
  const current = finished ? route.stops.length : Math.min(Math.floor(step / 4), route.stops.length - 1);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroll = scrollRef.current;
    const marker = scroll?.querySelector<HTMLElement>('[aria-current="step"]');
    if (scroll && marker) scroll.scrollTo({ left: Math.max(0, marker.offsetLeft - (scroll.clientWidth - marker.offsetWidth) / 2), behavior: "auto" });
  }, [current]);
  return <section className="route-map" aria-label={`Camino de ${adventure.title}`}>
    <div className="route-map-heading"><div><span className="eyebrow">TU CAMINO</span><strong>{adventure.title}</strong></div><span>{finished ? "¡Viaje completado!" : `Parada ${current + 1} de ${route.stops.length}`}</span></div>
    <div className="route-scroll" ref={scrollRef}><div className="route-canvas">
      <svg className="route-landscape" viewBox="0 0 1000 126" preserveAspectRatio="none" aria-hidden="true"><path className="route-hills" d="M0 92 Q90 30 180 95 Q260 52 330 95 Q430 24 530 95 Q640 48 710 95 Q800 20 890 95 Q950 68 1000 92 V126 H0 Z" /><path className="route-path" d="M83 29 C140 29 190 51 250 51 S355 29 417 29 S520 51 583 51 S685 29 750 29 S855 51 917 51" /></svg>
      <ol className="route-stops">{route.stops.map((stop, index) => <li key={stop.name} className={`route-stop ${index < current ? "visited" : index === current ? "current" : "upcoming"}`} aria-current={index === current ? "step" : undefined}><span className="route-stop-icon" aria-hidden="true">{stop.icon}{index === current && <span className="route-marker">✦</span>}</span><span>{stop.name}</span><small>{index < current ? "✓ Visitada" : index === current ? "Aquí estás" : "Por descubrir"}</small></li>)}</ol>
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
  const recognition = useRef<AbortController | null>(null);
  const active = useRef(true);
  const playCoco = useCallback(async (text: string, language: "es-ES" | "en-US" = "es-ES") => {
    setVoiceNotice("");
    const showError = () => setVoiceNotice("No se pudo reproducir la voz de Coco. Pulsa «Escuchar» para intentarlo de nuevo.");
    if (!await speak(text, language, showError)) showError();
  }, []);
  useEffect(() => { if (!profileId || !id) return; post<Game>("/game-sessions", { profileId, adventureId: id }).then(setGame).catch((e) => setError(e.message)); }, [profileId, id]);
  useEffect(() => { if (!id) return; setAdventure(null); api<Adventure[]>("/adventures").then((items) => setAdventure(items.find((item) => item.id === id) ?? null)).catch(() => setAdventure(null)); }, [id]);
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
  if (error && !game) return <Layout><main className="page"><ErrorNote error={error} /><Link to="/mundos">Volver a los mundos</Link></main></Layout>;
  if (!game) return <Layout><main className="page">Preparando tu aventura... ✨</main></Layout>;
  const finished = !game.activity || (feedback?.completed ?? false);
  return <Layout focused><main className="page game-page"><Link className="back" to="/mundos">← Volver a los mundos</Link>{adventure?.route && <RouteMap adventure={adventure} step={game.step} finished={finished} />}<div className="game-progress"><span>Tu aventura</span><strong>{Math.min(game.step + 1, game.total)} / {game.total}</strong><div className="progress-track"><div style={{ width: `${(game.step / game.total) * 100}%` }} /></div></div>{finished ? <div className="finish-card"><Coco variant="adventurer" /><div><span className="eyebrow">¡AVENTURA COMPLETADA!</span><h1>¡Lo has conseguido! 🎉</h1><p>Tu curiosidad y tu esfuerzo te han llevado hasta el final. Si quieres, ahora puedes descansar un poquito.</p><div className="prize">⭐ ¡Una aventura para recordar!</div>{profile?.voiceEnabled && feedback && <button className="sound-button" onClick={() => void playCoco(feedback.message)}>🔊 Escuchar explicación</button>}{voiceNotice && <p className="voice-notice" role="status">{voiceNotice}</p>}<ErrorNote error={error} /><div className="actions"><Link className="button primary" to="/mundos">Seguir explorando →</Link><button className="button secondary" onClick={() => void restart()}>Volver a jugar</button></div></div></div> : <div className="game-card"><div className="game-coco"><Coco variant={cocoForSubject[game.activity!.subject] ?? "adventurer"} /><div className="speech-bubble">¡Vamos paso a paso, tú puedes!</div></div><div className="challenge"><span className="eyebrow">{adventure?.route && game.step === game.total - 1 ? "✦ GRAN RETO FINAL" : "✦ UN NUEVO RETO"}</span><h1>{game.activity!.prompt}</h1>{profile?.voiceEnabled && <button className="sound-button" disabled={listening} onClick={() => void playCoco(feedback ? `${feedback.message} ${feedback.hint ?? ""}` : activityNarration(game.activity!), feedback ? "es-ES" : activityLanguage(game.activity!))}>🔊 {feedback ? "Escuchar explicación" : "Escuchar pregunta y opciones"}</button>}{game.activity!.visual && <div className="visual" aria-label="Pistas visuales">{game.activity!.visual.map((item, index) => <span key={index}>{item}</span>)}</div>}<ActivityView activity={game.activity!} onAnswer={answer} disabled={busy || !!feedback} />{profile?.voiceEnabled && profile.microphoneEnabled && !feedback && <button className="button secondary microphone-button" disabled={busy} onClick={() => { if (listening) { recognition.current?.abort(); recognition.current = null; setListening(false); } else void listen(); }}>{listening ? "Dejar de escuchar" : "🎙️ Responder hablando"}</button>}<ErrorNote error={error} />{voiceNotice && <p className="voice-notice" role="status">{voiceNotice}</p>}{feedback && <div className={`feedback ${feedback.correct ? "correct" : "try-again"}`} role="status"><strong>{feedback.correct ? "¡Genial! 🌟" : "¡Buen intento! 💜"}</strong><p>{feedback.message} {feedback.hint}</p>{adventure?.route && feedback.correct && !feedback.completed && feedback.step % 4 === 0 && <p>¡Has llegado a una nueva parada! Puedes descansar y volver cuando quieras.</p>}{feedback.earned > 0 && <small>+{feedback.earned} XP por tu esfuerzo</small>}<button className="button primary" onClick={next}>{feedback.correct ? "Continuar →" : "Intentarlo otra vez"}</button></div>}</div></div>}</main></Layout>;
}
function Parent() {
  const { profiles, refresh, error: profileError } = useProfiles();
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [educationLevel, setEducationLevel] = useState(1);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<Record<string, Progress[]>>({});
  useEffect(() => { api<{ parent: boolean }>("/session").then((value) => setUnlocked(value.parent)).catch((e) => setError(e.message)); }, []);
  useEffect(() => { if (!unlocked) return; Promise.all(profiles.map(async (p) => [p.id, await api<Progress[]>(`/profiles/${p.id}/progress`)] as const)).then((entries) => setProgress(Object.fromEntries(entries))).catch((e) => setError(e.message)); }, [profiles, unlocked]);
  async function unlock(event: React.FormEvent) { event.preventDefault(); try { await post("/parent/unlock", { pin }); setPin(""); setUnlocked(true); setError(""); } catch (e) { setError((e as Error).message); } }
  async function create(event: React.FormEvent) { event.preventDefault(); try { await post("/profiles", { name, educationLevel }); setName(""); await refresh(); setError(""); } catch (e) { setError((e as Error).message); } }
  async function toggle(profile: Profile) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ voiceEnabled: !profile.voiceEnabled }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function toggleMicrophone(profile: Profile) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ microphoneEnabled: !profile.microphoneEnabled }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function changeLevel(profile: Profile, level: number) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ educationLevel: level }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function lock() { await post("/parent/lock"); setUnlocked(false); }
  return <Layout><main className="page family-page"><Link className="back" to="/perfiles">← Volver</Link><div className="page-heading"><span className="eyebrow">UN ESPACIO PARA MAYORES</span><h1>Rincón de familia 🔒</h1><p>Configura los perfiles y acompaña sus descubrimientos.</p></div><ErrorNote error={error || profileError} />{!unlocked ? <form className="panel compact" onSubmit={unlock}><label htmlFor="pin">PIN parental</label><input id="pin" inputMode="numeric" type="password" autoComplete="off" minLength={6} maxLength={12} value={pin} onChange={(e) => setPin(e.target.value)} required /><button className="button primary">Desbloquear</button></form> : <><div className="panel"><div className="panel-heading"><h2>Perfiles</h2><button className="text-button" onClick={() => void lock()}>Bloquear panel</button></div><p className="level-help">Las edades son orientativas: elige el nivel que mejor se adapte. No guardamos fechas de nacimiento.</p><p className="level-help">El micrófono solo se usa al pulsar «Responder hablando». La voz se envía a Azure Speech para reconocer la respuesta.</p><form className="create-form" onSubmit={create}><label htmlFor="name">Nuevo perfil</label><input id="name" maxLength={24} placeholder="Nombre o apodo" value={name} onChange={(e) => setName(e.target.value)} required /><label htmlFor="new-level">Nivel educativo</label><select id="new-level" value={educationLevel} onChange={(e) => setEducationLevel(Number(e.target.value))}><option value={1}>Inicial · aprox. 4–5 años</option><option value={2}>Explorador · aprox. 6–7 años</option><option value={3}>Aventurero · aprox. 8–9 años</option></select><button className="button primary">Añadir</button></form>{profiles.map((profile) => <div className="family-profile" key={profile.id}><div><strong>{profile.name}</strong><p>⚡ {profile.xp} XP · ⭐ {profile.stars} estrellas · {progress[profile.id]?.filter((p) => p.completedAt).length ?? 0} aventuras completadas</p><label htmlFor={`level-${profile.id}`}>Nivel educativo </label><select id={`level-${profile.id}`} value={profile.educationLevel} onChange={(e) => void changeLevel(profile, Number(e.target.value))}><option value={1}>Inicial · aprox. 4–5 años</option><option value={2}>Explorador · aprox. 6–7 años</option><option value={3}>Aventurero · aprox. 8–9 años</option></select></div><div className="family-voice-actions"><button className="button secondary" onClick={() => void toggle(profile)}>Voz: {profile.voiceEnabled ? "activada" : "desactivada"}</button><button className="button secondary" disabled={!profile.voiceEnabled && !profile.microphoneEnabled} onClick={() => void toggleMicrophone(profile)}>Micrófono: {profile.microphoneEnabled ? "activado" : "desactivado"}</button></div></div>)}</div></>}</main></Layout>;
}

export default function App() {
  return <Routes><Route path="/" element={<Welcome />} /><Route path="/perfiles" element={<Profiles />} /><Route path="/mundos" element={<Worlds />} /><Route path="/aventura/:id" element={<AdventurePage />} /><Route path="/familia" element={<Parent />} /><Route path="*" element={<Welcome />} /></Routes>;
}
