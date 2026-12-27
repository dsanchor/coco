import { useCallback, useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, post, type Activity, type Adventure, type Feedback, type Game, type Profile, type Progress, type World } from "./api";
import { speak } from "./voice";

const coco = "/coco.png";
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
function Coco({ className = "" }: { className?: string }) {
  return <img className={`coco ${className}`} src={coco} alt="Coco, una simpática capibara científica" />;
}
function ErrorNote({ error }: { error: string }) {
  return error ? <p className="notice error" role="alert">{error}</p> : null;
}
function Welcome() {
  return <Layout><main className="hero"><div className="hero-copy"><span className="eyebrow">✦ UN MUNDO POR DESCUBRIR ✦</span><h1>¡Hola! Soy <em>Coco</em></h1><p>¿Preparada para vivir una aventura? Vamos a jugar, descubrir y aprender algo nuevo.</p><Link className="button primary" to="/perfiles">¡Vamos a jugar! <span>→</span></Link><div className="hero-badges"><span>⭐ Grandes descubrimientos</span><span>💜 A tu ritmo</span></div></div><div className="hero-art"><div className="art-glow" /><Coco /><span className="float star">✦</span><span className="float planet">🪐</span><span className="float sparkle">✧</span></div></main></Layout>;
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
  return <Layout><main className="page dashboard"><div className="dashboard-hello"><div><span className="eyebrow">✦ TU AVENTURA EMPIEZA AQUÍ</span><h1>¡Hola{profile ? `, ${profile.name}` : ""}!</h1><p>¿Qué descubriremos hoy?</p></div><div className="stats"><span>⚡ <b>{profile?.xp ?? 0}</b> XP</span><span>⭐ <b>{profile?.stars ?? 0}</b></span><span>🚀 Nivel <b>{Math.floor((profile?.xp ?? 0) / 100) + 1}</b></span></div></div><ErrorNote error={error} /><section className="featured"><div><span className="pill">AVENTURA DESTACADA</span><h2>El bosque misterioso</h2><p>¡Un tesoro nos espera! Ayuda a Coco a resolver las pistas.</p><Link className="button light" to="/aventura/bosque">Explorar aventura →</Link></div><Coco /></section><div className="section-title"><div><span className="eyebrow">ELIGE TU PRÓXIMA PARADA</span><h2>Explora los mundos</h2></div><span>¡Hay mucho por descubrir! ✨</span></div><div className="world-grid">{worlds.map((world) => { const adventure = adventures.find((item) => item.world === world.id); return <Link key={world.id} className={`world-card ${world.color}`} to={`/aventura/${adventure?.id ?? ""}`}><span className="world-icon">{world.icon}</span><h3>{world.title}</h3><p>{world.description}</p><span className="world-action">¡Explorar! →</span></Link>; })}</div></main></Layout>;
}
function ActivityView({ activity, onAnswer, disabled }: { activity: Activity; onAnswer: (answer: string | string[]) => void; disabled: boolean }) {
  const [ordering, setOrdering] = useState<string[]>([]);
  useEffect(() => setOrdering([]), [activity.id]);
  if (activity.type === "ordering") return <><div className="order-answer" aria-live="polite">{ordering.length ? ordering.join(" ") : "Toca las palabras en orden..."}</div><div className="answers">{activity.options.map((option, i) => <button className="answer" key={`${option}-${i}`} disabled={disabled || ordering.includes(option)} onClick={() => setOrdering([...ordering, option])}>{option}</button>)}</div><div className="actions"><button className="button secondary" onClick={() => setOrdering([])}>Volver a empezar</button><button className="button primary" disabled={disabled || ordering.length !== activity.options.length} onClick={() => onAnswer(ordering)}>Comprobar</button></div></>;
  return <div className="answers">{activity.options.map((option, i) => <button className="answer" key={`${option}-${i}`} disabled={disabled} onClick={() => onAnswer(option)}>{option}</button>)}</div>;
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
  useEffect(() => { if (!profileId || !id) return; post<Game>("/game-sessions", { profileId, adventureId: id }).then(setGame).catch((e) => setError(e.message)); }, [profileId, id]);
  async function answer(value: string | string[]) {
    if (!game?.activity || busy) return;
    setBusy(true); setError("");
    try {
      const response = await post<Feedback>(`/game-sessions/${game.id}/attempts`, { mutationId: crypto.randomUUID(), activityId: game.activity.id, answer: value });
      setFeedback(response);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  function next() { if (!game || !feedback) return; setGame({ ...game, step: feedback.step, activity: feedback.activity }); setFeedback(null); }
  async function restart() { if (!game) return; try { setGame(await post<Game>(`/game-sessions/${game.id}/restart`)); setFeedback(null); setError(""); } catch (e) { setError((e as Error).message); } }
  if (!profileId) return <Profiles />;
  if (error && !game) return <Layout><main className="page"><ErrorNote error={error} /><Link to="/mundos">Volver a los mundos</Link></main></Layout>;
  if (!game) return <Layout><main className="page">Preparando tu aventura... ✨</main></Layout>;
  const finished = !game.activity || (feedback?.completed ?? false);
  return <Layout focused><main className="page game-page"><Link className="back" to="/mundos">← Volver a los mundos</Link><div className="game-progress"><span>Tu aventura</span><strong>{Math.min(game.step + 1, game.total)} / {game.total}</strong><div className="progress-track"><div style={{ width: `${(game.step / game.total) * 100}%` }} /></div></div>{finished ? <div className="finish-card"><Coco /><div><span className="eyebrow">¡AVENTURA COMPLETADA!</span><h1>¡Lo has conseguido! 🎉</h1><p>Tu curiosidad y tu esfuerzo te han llevado hasta el final. Si quieres, ahora puedes descansar un poquito.</p><div className="prize">⭐ ¡Una aventura para recordar!</div><ErrorNote error={error} /><div className="actions"><Link className="button primary" to="/mundos">Seguir explorando →</Link><button className="button secondary" onClick={() => void restart()}>Volver a jugar</button></div></div></div> : <div className="game-card"><div className="game-coco"><Coco /><div className="speech-bubble">¡Vamos paso a paso, tú puedes!</div></div><div className="challenge"><span className="eyebrow">✦ UN NUEVO RETO</span><h1>{game.activity!.prompt}</h1>{profile?.voiceEnabled && <button className="sound-button" onClick={() => void speak(game.activity!.prompt, game.activity!.subject === "english" ? "en-US" : "es-ES")}>🔊 Escuchar</button>}{game.activity!.visual && <div className="visual" aria-label="Pistas visuales">{game.activity!.visual.map((item, index) => <span key={index}>{item}</span>)}</div>}<ActivityView activity={game.activity!} onAnswer={answer} disabled={busy || !!feedback} /><ErrorNote error={error} />{feedback && <div className={`feedback ${feedback.correct ? "correct" : "try-again"}`} role="status"><strong>{feedback.correct ? "¡Genial! 🌟" : "¡Buen intento! 💜"}</strong><p>{feedback.message} {feedback.hint}</p>{feedback.earned > 0 && <small>+{feedback.earned} XP por tu esfuerzo</small>}<button className="button primary" onClick={next}>{feedback.correct ? "Continuar →" : "Intentarlo otra vez"}</button></div>}</div></div>}</main></Layout>;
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
  async function changeLevel(profile: Profile, level: number) { try { await api(`/profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ educationLevel: level }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function lock() { await post("/parent/lock"); setUnlocked(false); }
  return <Layout><main className="page family-page"><Link className="back" to="/perfiles">← Volver</Link><div className="page-heading"><span className="eyebrow">UN ESPACIO PARA MAYORES</span><h1>Rincón de familia 🔒</h1><p>Configura los perfiles y acompaña sus descubrimientos.</p></div><ErrorNote error={error || profileError} />{!unlocked ? <form className="panel compact" onSubmit={unlock}><label htmlFor="pin">PIN parental</label><input id="pin" inputMode="numeric" type="password" autoComplete="off" minLength={6} maxLength={12} value={pin} onChange={(e) => setPin(e.target.value)} required /><button className="button primary">Desbloquear</button></form> : <><div className="panel"><div className="panel-heading"><h2>Perfiles</h2><button className="text-button" onClick={() => void lock()}>Bloquear panel</button></div><p className="level-help">Las edades son orientativas: elige el nivel que mejor se adapte. No guardamos fechas de nacimiento.</p><form className="create-form" onSubmit={create}><label htmlFor="name">Nuevo perfil</label><input id="name" maxLength={24} placeholder="Nombre o apodo" value={name} onChange={(e) => setName(e.target.value)} required /><label htmlFor="new-level">Nivel educativo</label><select id="new-level" value={educationLevel} onChange={(e) => setEducationLevel(Number(e.target.value))}><option value={1}>Inicial · aprox. 4–5 años</option><option value={2}>Explorador · aprox. 6–7 años</option><option value={3}>Aventurero · aprox. 8–9 años</option></select><button className="button primary">Añadir</button></form>{profiles.map((profile) => <div className="family-profile" key={profile.id}><div><strong>{profile.name}</strong><p>⚡ {profile.xp} XP · ⭐ {profile.stars} estrellas · {progress[profile.id]?.filter((p) => p.completedAt).length ?? 0} aventuras completadas</p><label htmlFor={`level-${profile.id}`}>Nivel educativo </label><select id={`level-${profile.id}`} value={profile.educationLevel} onChange={(e) => void changeLevel(profile, Number(e.target.value))}><option value={1}>Inicial · aprox. 4–5 años</option><option value={2}>Explorador · aprox. 6–7 años</option><option value={3}>Aventurero · aprox. 8–9 años</option></select></div><button className="button secondary" onClick={() => void toggle(profile)}>Voz: {profile.voiceEnabled ? "activada" : "desactivada"}</button></div>)}</div></>}</main></Layout>;
}

export default function App() {
  return <Routes><Route path="/" element={<Welcome />} /><Route path="/perfiles" element={<Profiles />} /><Route path="/mundos" element={<Worlds />} /><Route path="/aventura/:id" element={<AdventurePage />} /><Route path="/familia" element={<Parent />} /><Route path="*" element={<Welcome />} /></Routes>;
}
