import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { imageUrl } from '../lib/api.js';
import { IMAGE_SIZE } from '../three/quality.js';
import { artistAvatar, fingerprint, portrait } from '../lib/fingerprint.js';
import { clock, count, coverId, genreTags, priceLabel } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { createJourney, LEVELS } from '../three/journey.js';
import { watchContext } from '../three/quality.js';
import { BuyButton } from './Actions.jsx';
import { PauseIcon, PlayIcon } from './Icons.jsx';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const STEPS = [['arrivee', 'Arrivée'], ['titres', 'Titres'], ['projet', 'Le projet'], ['artistes', 'Artistes'], ['sortie', 'Rejoindre'], ['decouvrir', 'Découvrir']];
const fonts = () => Promise.race([Promise.all([document.fonts.load('600 80px Unbounded'), document.fonts.load('500 40px "Instrument Sans"'), document.fonts.load('600 40px "Instrument Sans"')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});

/**
 * La page d'accueil en un seul voyage : le scroll fait avancer la caméra dans le tunnel.
 * Le HTML ne porte que ce qui doit rester cliquable et lisible par tous : boutons, titre en vue, repères.
 */
export default function Journey({ stats, tracks, artists, catalogue = [], contest, onUnsupported }) {
  const player = usePlayer();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const live = useRef({});
  live.current = { player, tracks, artists, navigate };

  const route = useRef(null);
  const view = useRef(null);
  const canvas = useRef(null);
  const intro = useRef(null);
  const hint = useRef(null);
  const exit = useRef(null);
  const deep = useRef(null);
  const sceneRef = useRef(null);
  const [focus, setFocus] = useState(-1);
  const [section, setSection] = useState('arrivee');
  const [ready, setReady] = useState(false);
  const [gen, setGen] = useState(0); // augmente quand la scène doit être reconstruite (contexte WebGL rendu)
  const [peek, setPeek] = useState(-1); // titre survolé dans le tunnel : sa fiche s'accroche à la pochette
  const card = useRef(null);
  const armed = useRef(false); // la plongée finale ouvre Découvrir (voir plus bas)

  const goTo = (key) => {
    const scene = sceneRef.current;
    if (!scene || !route.current) return;
    const top = route.current.getBoundingClientRect().top + window.scrollY;
    const range = route.current.offsetHeight - window.innerHeight;
    // « Découvrir » : on descend jusqu'au fond, la plongée ouvre la page en continuité.
    if (key === 'decouvrir') armed.current = true;
    window.scrollTo({ top: top + scene.marks()[key] * range + 2, behavior: 'smooth' });
  };

  useEffect(() => {
    let scene;
    try {
      scene = createJourney(canvas.current);
    } catch {
      onUnsupported?.();
      return undefined;
    }
    sceneRef.current = scene;
    // Le tunnel est toute la page : pas de pied de page après lui (il ajoutait du défilement après la plongée).
    document.documentElement.dataset.voyage = '';
    // Téléphone en arrière-plan, pilote graphique qui redémarre : le contexte WebGL peut être perdu.
    // On cesse de dessiner, puis on reconstruit la scène quand il revient ; sinon, version sans 3D.
    let lost = false;
    const unwatch = watchContext(canvas.current, { onLost: () => (lost = true), onRestored: () => setGen((g) => g + 1), onGiveUp: () => onUnsupported?.() });
    const el = view.current;
    const fit = () => el.style.setProperty('--word-w', `${Math.round(scene.resize(el.clientWidth, el.clientHeight))}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    let alive = true;
    fonts().then(() => alive && (scene.buildTexts(), setReady(true)));

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);

    const target = [0, 0];
    const pointer = [0, 0];
    let hover = null;
    let lastPick = 0;
    // La fiche du titre survolé : elle reste ouverte tant que le curseur est sur la pochette ou sur elle,
    // et se ferme un court instant après, pour qu'on puisse passer de l'une à l'autre.
    let peeked = -1;
    let closing = 0;
    const show = (i) => {
      clearTimeout(closing);
      closing = 0;
      if (i !== peeked) setPeek((peeked = i));
    };
    const hide = (delay) => {
      if (peeked < 0 || closing) return;
      closing = setTimeout(() => {
        closing = 0;
        setPeek((peeked = -1));
      }, delay);
    };
    const onMove = (e) => {
      target[0] = (e.clientX / window.innerWidth) * 2 - 1;
      target[1] = (e.clientY / window.innerHeight) * 2 - 1;
      const now = performance.now();
      if (card.current?.contains(e.target)) {
        hover = peeked >= 0 ? { type: 'track', index: peeked, id: live.current.tracks[peeked]?.track_id } : null;
        show(peeked);
        return;
      }
      if (e.target !== canvas.current) hover = null;
      else if (now - lastPick > 70) {
        lastPick = now;
        hover = scene.pick(e.clientX, e.clientY);
      }
      canvas.current.style.cursor = hover ? 'pointer' : '';
      if (hover?.type === 'track') show(hover.index);
      else hide(260);
    };
    const onClick = (e) => {
      const hit = scene.pick(e.clientX, e.clientY);
      const { player: p, tracks: t, artists: a, navigate: go } = live.current;
      if (hit?.type === 'track' && t[hit.index]) {
        p.toggle(t[hit.index], t);
        show(hit.index); // au doigt, pas de survol : le toucher ouvre aussi la fiche
      }
      if (hit?.type === 'artist' && a[hit.index]) go(`/artist/${a[hit.index].user_id}`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.current.addEventListener('click', onClick);

    const levels = new Float32Array(LEVELS);
    const history = new Float32Array(64);
    const t0 = performance.now();
    let last = { focus: -1, section: 'arrivee' };
    let first = true;
    // La plongée finale n'ouvre Découvrir que si l'on y descend vraiment : pas au retour par « précédent »,
    // qui ramène l'accueil tout en bas.
    // Armée seulement par un geste de l'utilisateur fait plus haut dans le tunnel : un défilement
    // remis en place par le navigateur ne compte pas.
    let gone = false;
    let seen = 0;
    const arm = () => {
      if (seen < 0.9) armed.current = true;
    };
    const gestures = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
    gestures.forEach((g) => window.addEventListener(g, arm, { passive: true }));
    let raf;
    const frame = (ms) => {
      raf = requestAnimationFrame(frame);
      if (!visible || lost || !route.current) return;
      const time = ms / 1000;
      pointer[0] += (target[0] - pointer[0]) * 0.05;
      pointer[1] += (target[1] - pointer[1]) * 0.05;
      const rect = route.current.getBoundingClientRect();
      const range = rect.height - window.innerHeight;
      const progress = range > 0 ? clamp(-rect.top / range) : 0;
      const p = live.current.player;
      const [bass, mid] = p.levels();
      history.copyWithin(1, 0);
      history[0] = bass;
      for (let i = 0; i < LEVELS; i += 1) {
        const idle = 0.12 * (0.5 + 0.5 * Math.sin(time * 0.8 - i * 0.35));
        const wanted = p.playing ? history[Math.min(63, i * 2)] * 1.5 + mid * 0.5 : idle;
        levels[i] += (wanted - levels[i]) * 0.35;
      }
      const info = scene.render({ time, intro: clamp((performance.now() - t0) / 2400), progress, pointer, levels, bass: p.playing ? bass : 0, playingId: p.playing ? p.track?.track_id : '', hover, snap: first });
      first = false;

      const arrive = clamp((performance.now() - t0 - 1100) / 900);
      const out = clamp(info.dive / 0.3);
      intro.current.style.opacity = arrive * (1 - out);
      intro.current.style.transform = `translateY(${(1 - arrive) * 14}px) scale(${1 + out * 0.2})`;
      intro.current.style.visibility = out >= 1 ? 'hidden' : '';
      hint.current.style.opacity = arrive * (1 - clamp(info.dive / 0.08));
      exit.current.style.opacity = info.exit;
      exit.current.style.visibility = info.exit < 0.02 ? 'hidden' : 'visible';
      exit.current.style.transform = `translateY(${(1 - info.exit) * 24}px)`;
      canvas.current.style.opacity = 1 - info.exit * 0.82 * (1 - info.fond);
      deep.current.style.opacity = info.porte;
      deep.current.style.visibility = info.porte < 0.02 ? 'hidden' : 'visible';
      deep.current.style.transform = `translateY(${((1 - info.porte) * (info.fond > 0.3 ? -18 : 18)).toFixed(1)}px)`;
      seen = progress;
      if (armed.current && !gone && info.fond > 0.97) {
        gone = true;
        // Au bout du tunnel, on arrive sur la vue en liste ; le rail de gauche mène aux vues du ciel.
        live.current.navigate('/browse', { state: { liste: true } });
      }
      // La fiche suit sa pochette pendant que la caméra avance ; elle se ferme si la pochette quitte l'écran.
      if (peeked >= 0 && card.current) {
        const a = scene.anchor(peeked);
        if (!a) hide(0);
        else {
          const w = card.current.offsetWidth;
          const h = card.current.offsetHeight;
          const vw = view.current.clientWidth;
          const vh = view.current.clientHeight;
          const right = a.x < vw / 2; // pochette à gauche : la fiche s'ouvre vers le centre, à sa droite
          const x = clamp(right ? a.x + a.half + 14 : a.x - a.half - 14 - w, 12, vw - w - 12);
          const y = clamp(a.y - h / 2, 84, vh - h - 110);
          card.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      }
      if (info.focus !== last.focus || info.section !== last.section) {
        last = { focus: info.focus, section: info.section };
        setFocus(info.focus);
        setSection(info.section);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(closing);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.current?.removeEventListener('click', onClick);
      gestures.forEach((g) => window.removeEventListener(g, arm));
      unwatch();
      scene.dispose();
      sceneRef.current = null;
      delete document.documentElement.dataset.voyage;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gen]);

  // Le contenu réel entre dans le tunnel dès qu'il est chargé (et que les polices sont prêtes pour les noms).
  const content = useMemo(
    () => ({
      tracks: tracks.map((t) => ({ id: t.track_id, image: imageUrl(t.cover_url, IMAGE_SIZE) || fingerprint(coverId(t), 512), fallback: fingerprint(coverId(t), 512) })),
      artists: artists.map((a) => ({ id: a.user_id, image: artistAvatar(a), fallback: portrait(a.user_id, 240), name: a.artist_name })),
      catalogue: catalogue.map((t) => ({ id: t.track_id, image: imageUrl(t.cover_url, 256) || fingerprint(coverId(t)), fallback: fingerprint(coverId(t)) })),
    }),
    [tracks, artists, catalogue],
  );
  // La scène n'est reconstruite que si les pochettes ou les artistes changent vraiment
  // (un compteur d'écoutes qui bouge ne doit pas faire clignoter le tunnel).
  const contentKey = JSON.stringify(content);
  useEffect(() => {
    if (!ready || !sceneRef.current) return;
    const screens = sceneRef.current.setContent(content);
    route.current.style.height = `${Math.round((screens + 1) * 100)}svh`;
    if (hash === '#manifeste') requestAnimationFrame(() => goTo('projet'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, contentKey, hash, gen]);

  const peeked = peek >= 0 ? tracks[peek] : null;
  // Le bandeau du bas montre le titre le plus proche ; il s'efface quand une fiche est ouverte au survol.
  const seen = !peeked && section === 'titres' && focus >= 0 ? tracks[focus] : null;
  const playing = seen && player.playing && player.track?.track_id === seen.track_id;
  const current = player.track || tracks[0];

  return (
    <div className="voyage" ref={route}>
      <section className="vue" ref={view} aria-label="Kloud">
        <canvas ref={canvas} aria-hidden="true" />

        <div className="hero-ui" ref={intro}>
          <p className="mono hero-top">Marketplace musicale · sans abonnement</p>
          <div className="hero-bottom">
            <h1>
              <span className="sr-only">Kloud. </span>Achète-la. <em>Garde-la.</em>
            </h1>
            <div className="ctas">
              <Link className="pill plein" to="/browse">
                Découvrir le catalogue
              </Link>
              {current && (
                <button className="pill fil" type="button" onClick={() => player.toggle(current, tracks)}>
                  {player.playing ? <PauseIcon /> : <PlayIcon />}
                  <span>{player.playing ? 'Mettre en pause' : 'Écouter un extrait'}</span>
                </button>
              )}
            </div>
            {stats && (
              <p className="chiffres">
                <span><b>{count(stats.tracks_count)}</b> titres</span>
                <span><b>{count(stats.artists_count)}</b> artistes</span>
                <span><b>{count(stats.users_count)}</b> membres</span>
              </p>
            )}
            {contest && (
              <Link className="mono lien" to={contest.to}>
                {contest.label} →
              </Link>
            )}
          </div>
        </div>
        <p className="mono plonge" ref={hint} aria-hidden="true">
          Fais défiler pour plonger ↓
        </p>

        {/* Le titre en vue dans le tunnel : c'est ici qu'on l'écoute et qu'on ouvre sa fiche. */}
        <div className={`hud ${seen ? 'on' : ''}`} aria-live="polite">
          {seen && (
            <>
              <div className="hud-txt">
                <b>{seen.title}</b>
                <span>{seen.artist_name}</span>
              </div>
              <span className="prix">{priceLabel(seen)}</span>
              <button type="button" className="pill plein" onClick={() => player.toggle(seen, tracks)}>
                {playing ? <PauseIcon /> : <PlayIcon />}
                {playing ? 'Pause' : 'Écouter'}
              </button>
              <Link className="pill fil" to={`/track/${seen.track_id}`}>
                Voir
              </Link>
            </>
          )}
        </div>

        <div className="sortie" ref={exit}>
          <span className="mono">Pour les artistes</span>
          <h2>
            Ta musique,
            <br />
            <em>ton prix.</em>
          </h2>
          <p>95 % de chaque vente · retrait dès 10 € · paiements par Stripe</p>
          <Link className="mono lien" to="/contact">Une idée, un bug ? Écris-nous →</Link>
          <div className="ctas">
            <Link className="pill accent" to={user?.role === 'artist' ? '/artist-dashboard' : user ? '/settings?tab=artist' : '/register?artiste=1'}>
              Ouvrir mon espace artiste
            </Link>
            <Link className="pill fil" to="/browse">
              Tout le catalogue
            </Link>
          </div>
        </div>

        {peeked && <Peek ref={card} track={peeked} queue={tracks} />}

        {/* Au bout du tunnel : le ciel de Découvrir, son titre, et l'entrée. Descendre encore y plonge. */}
        <div className="fond" ref={deep}>
          <span className="mono">Tout le catalogue{stats?.tracks_count ? ` · ${count(stats.tracks_count)} titres` : ''}</span>
          <p>Découvrir</p>
          <button type="button" className="pill plein" onClick={() => goTo('decouvrir')}>
            Entrer
          </button>
        </div>

        <nav className="reperes" aria-label="Étapes de la page">
          {STEPS.map(([key, label]) => (
            <button key={key} type="button" aria-current={section === key ? 'step' : undefined} onClick={() => goTo(key)}>
              <span>{label}</span>
              <i />
            </button>
          ))}
        </nav>
      </section>

      {/* Le même contenu en texte, pour les lecteurs d'écran et les moteurs de recherche. */}
      <div className="sr-only">
        <h2>Derniers titres</h2>
        <ul>
          {tracks.map((t) => (
            <li key={t.track_id}>
              <Link to={`/track/${t.track_id}`}>{t.title}, {t.artist_name}, {priceLabel(t)}</Link>
            </li>
          ))}
        </ul>
        <h2>Possédé, pas loué</h2>
        <p>Un paiement, une fois : le titre reste dans ta bibliothèque. Le fichier original, téléchargeable. 95 % pour l’artiste, qui fixe son prix.</p>
        <h2>Artistes</h2>
        <ul>
          {artists.map((a) => (
            <li key={a.user_id}>
              <Link to={`/artist/${a.user_id}`}>{a.artist_name}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * La fiche d'un titre survolé dans le tunnel : qui, quoi, crédits, et de quoi l'écouter et l'acheter.
 * Pour un visiteur non connecté, « Acheter » mène à la connexion puis revient sur la page du titre.
 */
const Peek = forwardRef(function Peek({ track, queue }, ref) {
  const player = usePlayer();
  const on = player.playing && player.track?.track_id === track.track_id;
  const facts = [genreTags(track.genre)[0], track.duration ? clock(track.duration) : '', track.bpm ? `${track.bpm} BPM` : ''].filter(Boolean).join(' · ');
  const credits = [track.producer && `Prod. ${track.producer}`, track.beatmaker && `Beat ${track.beatmaker}`].filter(Boolean).join(' · ');
  return (
    <aside className="apercu" ref={ref} aria-label={track.title}>
      {facts && <span className="mono">{facts}</span>}
      <b className="apercu-titre">{track.title}</b>
      <Link className="apercu-qui" to={`/artist/${track.artist_id}`}>{track.artist_name}</Link>
      {credits && <span className="apercu-credits">{credits}</span>}
      <div className="apercu-actions">
        <button type="button" className="jouer apercu-jouer" aria-pressed={on} aria-label={on ? 'Mettre en pause' : 'Écouter l’extrait'} onClick={() => player.toggle(track, queue)}>
          {on ? <PauseIcon /> : <PlayIcon />}
        </button>
        <BuyButton item={track} back={`/track/${track.track_id}`} />
      </div>
      <Link className="apercu-lien" to={`/track/${track.track_id}`}>Voir la fiche complète →</Link>
    </aside>
  );
});
