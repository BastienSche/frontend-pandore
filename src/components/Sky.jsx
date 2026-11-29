/**
 * Le ciel de Découvrir : la scène 3D (src/three/sky.js), ses gestes et ce qui s'affiche par-dessus
 * (étiquette sous le curseur, noms des constellations, fiche du titre mis au point).
 *
 * Cliquer une pochette la met au point et lance son extrait ; tant qu'une pochette est au point,
 * la caméra suit le lecteur : les extraits s'enchaînent et on glisse de titre en titre (la balade).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { imageUrl } from '../lib/api.js';
import { artistAvatar, fingerprint, portrait } from '../lib/fingerprint.js';
import { coverId, priceLabel } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { createSky } from '../three/sky.js';
import { IMAGE_SIZE, watchContext } from '../three/quality.js';
import { AlbumFiche, ArtistFiche, TrackFiche } from './Fiches.jsx';
import { CloseIcon, NextIcon, PlayIcon, PrevIcon } from './Icons.jsx';

const cover = (item) => ({ image: item.cover_url ? imageUrl(item.cover_url, IMAGE_SIZE) : fingerprint(coverId(item)), fallback: fingerprint(coverId(item)), artist: item.artist_id });
const KIND = {
  titres: { id: (t) => t.track_id, def: (t) => ({ id: t.track_id, ...cover(t) }), href: (t) => `/track/${t.track_id}`, name: (t) => t.title, sub: (t) => t.artist_name, none: 'Aucun titre ne correspond.' },
  albums: { id: (a) => a.album_id, def: (a) => ({ id: a.album_id, ...cover(a) }), href: (a) => `/album/${a.album_id}`, name: (a) => a.title, sub: (a) => a.artist_name, none: 'Aucun album ne correspond.' },
  artistes: { id: (a) => a.user_id, def: (a) => ({ id: a.user_id, image: artistAvatar(a), fallback: portrait(a.user_id, 240), round: true, artist: a.user_id }), href: (a) => `/artist/${a.user_id}`, name: (a) => a.artist_name, sub: () => 'Artiste', none: 'Aucun artiste ne correspond.' },
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SHEET = 0.56; // hauteur du volet de la fiche sur téléphone (voir ciel.css)
/**
 * @param {{ kind: 'titres'|'albums'|'artistes', pool: object[], shown: object[], formation: string, groupOf?: Function,
 *           topRef: object, loading: boolean, onGroup?: Function, onFail: Function }} props
 *   pool : tout ce qui existe (ce qui n'est pas dans `shown` recule au loin) ; shown : ce qui passe les filtres, dans l'ordre du tri.
 */
export default function Sky({ kind, pool, shown, formation, groupOf, topRef, loading, onGroup, onFail }) {
  const K = KIND[kind];
  const stage = useRef(null);
  const canvas = useRef(null);
  const sky = useRef(null);
  const bulle = useRef(null);
  const marks = useRef(null);
  const fitRef = useRef(() => {});
  const player = usePlayer();
  const { ownedTrack } = useAuth();
  const navigate = useNavigate();
  const [focus, setFocus] = useState(null);
  const [hover, setHover] = useState(null);
  const [groups, setGroups] = useState([]);
  const [touched, setTouched] = useState(false);
  const [gen, setGen] = useState(0); // reconstruction de la scène après une perte du contexte WebGL

  const byId = useMemo(() => new Map(pool.map((x) => [KIND[kind].id(x), x])), [pool, kind]);
  const defs = useMemo(() => pool.map(KIND[kind].def), [pool, kind]);
  const ids = useMemo(() => shown.map(KIND[kind].id), [shown, kind]);

  /** Met un titre au point ; s'il s'agit d'un titre, lance aussi son extrait. */
  const pick = (id) => {
    setTouched(true);
    const item = id && byId.get(id);
    if (!item) return setFocus(null);
    if (kind !== 'titres') return setFocus(focus === id ? null : id);
    const same = player.track?.track_id === id;
    if (focus === id) return player.toggle(item, shown);
    setFocus(id);
    if (!(same && player.playing)) player.toggle(item, shown);
    return undefined;
  };
  const step = (dir) => {
    const i = ids.indexOf(focus);
    if (i < 0 || ids.length < 2) return;
    const id = ids[(i + dir + ids.length) % ids.length];
    setFocus(id);
    if (kind === 'titres' && player.playing && player.track?.track_id !== id) player.toggle(byId.get(id), shown);
  };
  // Les écouteurs de la scène sont posés une fois : ils lisent l'état courant ici.
  const live = useRef({});
  live.current = { player, focus, pick, step, kind, K, byId, topRef, onFail };

  useEffect(() => {
    const el = canvas.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let scene;
    try {
      scene = createSky(el, { still });
    } catch {
      live.current.onFail();
      return undefined;
    }
    sky.current = scene;
    let lost = false;
    const unwatch = watchContext(el, { onLost: () => (lost = true), onRestored: () => setGen((g) => g + 1), onGiveUp: () => live.current.onFail() });
    document.documentElement.dataset.ciel = ''; // le tunnel de fond se met en veille
    // Le cadre libre : sous l'en-tête, au-dessus de ce qui flotte en bas (balade, rail sur téléphone, lecteur),
    // à droite du rail. La formation y tient entière, sans rien sous l'interface.
    const fit = () => {
      const box = stage.current.getBoundingClientRect();
      const narrow = box.width < 760;
      const root = stage.current.parentElement;
      const head = live.current.topRef.current;
      const top = head ? Math.max(90, head.getBoundingClientRect().bottom - box.top - 14) : 160;
      const dock = live.current.player.track ? 96 : 0;
      const floor = [root.querySelector('.ciel-bas'), narrow && root.querySelector('.ciel-rail')]
        .filter(Boolean)
        .map((el) => box.bottom - el.getBoundingClientRect().top + 10);
      const bottom = Math.max(dock + (narrow ? 150 : 84), ...floor);
      const rail = root.querySelector('.ciel-rail');
      const nav = 84; // barre de navigation
      // Au point, la pochette se loge à gauche du volet de la fiche (ordinateur) ou au-dessus (téléphone).
      const panel = narrow ? 0 : Math.min(380, box.width * 0.34) + Math.max(16, box.width * 0.04);
      const sheetTop = box.height * (1 - SHEET) - 14 - dock;
      const freeH = narrow ? sheetTop - nav - 16 : box.height - nav - dock - 40;
      const freeW = box.width - panel - 48;
      scene.resize(box.width, box.height, {
        top,
        bottom,
        left: narrow || !rail ? 0 : rail.getBoundingClientRect().right - box.left + 12,
        right: 0,
        focusFrac: Math.max(0.12, Math.min(0.5, (Math.min(freeH, freeW) * 0.82) / box.height)),
        focusShift: narrow ? [0, (nav + sheetTop) / 2 - box.height / 2] : [-panel / 2, (nav - dock - 40) / 2],
      });
    };
    fitRef.current = fit;
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(stage.current);
    if (live.current.topRef.current) sizes.observe(live.current.topRef.current);

    const free = () => {
      if (!live.current.focus) return;
      scene.release();
      setFocus(null);
    };
    const pts = new Map();
    let start = [0, 0];
    let moved = false;
    let downAt = 0;
    let pinch = 0;
    let aim = null; // dernier point survolé à la souris, à tester à la prochaine image
    let hot = null;
    const local = (e) => {
      const b = el.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top, b];
    };
    const onDown = (e) => {
      if (e.button) return;
      try {
        el.setPointerCapture(e.pointerId); // le glisser continue hors de la scène
      } catch {
        // pointeur déjà relâché : le geste reste suivi tant qu'il survole la scène
      }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      start = [e.clientX, e.clientY];
      moved = pts.size > 1;
      downAt = performance.now();
      pinch = 0;
      stage.current.dataset.saisi = '';
    };
    const onMove = (e) => {
      const [x, y, b] = local(e);
      if (e.pointerType === 'mouse') {
        scene.pointer((x / b.width) * 2 - 1, (y / b.height) * 2 - 1);
        aim = pts.size ? null : [x, y];
      }
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      if (pts.size === 2) {
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        const [a, c] = [...pts.values()];
        const d = Math.hypot(a[0] - c[0], a[1] - c[1]);
        if (pinch) {
          free();
          scene.zoom(Math.log(d / pinch) * 0.9, (a[0] + c[0]) / 2 - b.left, (a[1] + c[1]) / 2 - b.top);
        }
        pinch = d;
        moved = true;
        return;
      }
      if (!moved) {
        if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 6) return;
        moved = true;
        free();
        setTouched(true);
      }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      scene.pan(e.clientX - prev[0], e.clientY - prev[1]);
    };
    const onUp = (e) => {
      if (!pts.delete(e.pointerId)) return;
      pinch = 0;
      if (!pts.size) delete stage.current.dataset.saisi;
      if (e.type === 'pointerup' && !moved && performance.now() - downAt < 500) {
        const [x, y] = local(e);
        live.current.pick(scene.pick(x, y));
      }
    };
    const onLeave = () => {
      aim = null;
      hot = null;
      scene.hover(null);
      scene.pointer(0, 0);
      setHover(null);
    };
    // La page ne défile pas : où que soit le curseur, la molette (ou le pincement) plonge dans le ciel.
    // Seuls les éléments qui défilent eux-mêmes (filtres, menus, fenêtres) gardent leur molette.
    const onWheel = (e) => {
      if (e.target.closest?.('.puces, .menu, .file, .voile, .feuille, .ciel-fiche, select')) return;
      e.preventDefault();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) return scene.pan(-e.deltaX, 0);
      const [x, y] = local(e);
      const delta = clamp(e.deltaY * (e.deltaMode === 1 ? 32 : 1), -240, 240);
      const amount = delta * (e.ctrlKey ? -0.012 : 0.0016);
      if (!amount) return undefined;
      free();
      if (scene.zoom(amount, x, y)) setTouched(true);
      return undefined;
    };
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      const now = live.current;
      if (e.key === 'Escape' && now.focus) setFocus(null);
      else if (e.key === 'ArrowRight' && now.focus) now.step(1);
      else if (e.key === 'ArrowLeft' && now.focus) now.step(-1);
      else if (e.key === 'Enter' && now.focus && (e.target === document.body || e.target === el)) navigate(now.K.href(now.byId.get(now.focus)));
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onLeave);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);

    const history = new Float32Array(64);
    let last = performance.now();
    let raf;
    const frame = (ms) => {
      raf = requestAnimationFrame(frame);
      if (lost) return;
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      const time = ms / 1000;
      const p = live.current.player;
      history.copyWithin(1, 0);
      // Sans musique, le nuage respire : une vague lente part du centre de temps en temps.
      history[0] = p.playing ? p.levels()[0] : still ? 0 : 0.12 * Math.max(0, Math.sin(time * 0.9)) ** 8;
      if (aim) {
        const id = scene.pick(aim[0], aim[1]);
        aim = null;
        if (id !== hot) {
          hot = id;
          scene.hover(id);
          setHover(id);
        }
      }
      scene.render({ time, dt, history, playing: p.playing && p.track ? p.track.track_id : null });
      const tip = bulle.current;
      if (tip) {
        const at = hot && !pts.size ? scene.place(hot) : null;
        tip.style.opacity = at ? '1' : '0';
        if (at) tip.style.transform = `translate3d(${at[0].toFixed(1)}px, ${(at[1] - 10).toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
      const tags = marks.current?.children;
      if (tags?.length) {
        const at = scene.groupMarks();
        for (let i = 0; i < tags.length; i += 1) {
          const ok = at[i]?.[2];
          tags[i].style.visibility = ok ? 'visible' : 'hidden';
          if (ok) tags[i].style.transform = `translate3d(${at[i][0].toFixed(1)}px, ${at[i][1].toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      delete document.documentElement.dataset.ciel;
      unwatch();
      sky.current = null;
      scene.dispose();
    };
  }, [navigate, gen]);

  // Le contenu ou la formation changent : les pochettes volent vers leur nouvelle place.
  const signature = `${kind}|${formation}|${pool.length}|${ids.join(',')}`;
  useEffect(() => {
    if (!sky.current) return;
    const found = sky.current.update({ list: defs, active: ids, formation, groupOf: groupOf ? (def) => groupOf(byId.get(def.id)) : undefined });
    setGroups(found.map((g) => ({ key: g.key, label: g.label, count: g.count })));
    setHover(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, gen]);

  useEffect(() => {
    if (focus && !ids.includes(focus)) setFocus(null);
    else sky.current?.focus(focus);
  }, [focus, ids]);

  // Le lecteur apparaît ou disparaît, le bouton du bas arrive avec le catalogue : on recadre.
  const docked = Boolean(player.track);
  const filled = ids.length > 0;
  useEffect(() => fitRef.current(), [docked, filled, Boolean(focus)]);

  // La balade : la mise au point suit le titre en cours.
  const current = player.track?.track_id;
  useEffect(() => {
    if (kind === 'titres' && focus && current && current !== focus && player.playing && ids.includes(current)) setFocus(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const item = focus ? byId.get(focus) : null;
  const seen = hover && hover !== focus ? byId.get(hover) : null;
  const active = Boolean(item) && player.playing && current === focus;
  const balade = () => {
    const from = ids.includes(current) ? current : ids[0];
    pick(from === focus ? ids[(ids.indexOf(from) + 1) % ids.length] : from);
  };

  return (
    <div className="ciel-scene" ref={stage} data-mise={focus ? '' : undefined} data-vise={hover ? '' : undefined}>
      <canvas ref={canvas} aria-hidden="true" />

      <div className="ciel-marques" ref={marks}>
        {groups.map((g) => (
          <button key={g.key || 'autres'} type="button" disabled={!g.key || !onGroup} onClick={() => onGroup(g.key)}>
            <b>{g.label}</b>
            <span>{g.count}</span>
          </button>
        ))}
      </div>

      <p className="ciel-bulle" ref={bulle} aria-hidden="true">
        {seen && (
          <>
            <b>{K.name(seen)}</b>
            <span>{K.sub(seen)}</span>
            {kind !== 'artistes' && <i>{kind === 'titres' && ownedTrack(seen.track_id) ? 'À toi' : priceLabel(seen)}</i>}
          </>
        )}
      </p>

      {loading ? <p className="ciel-etat">Chargement du catalogue…</p> : ids.length === 0 ? <p className="ciel-etat">{K.none}</p> : null}

      {!item && ids.length > 0 && (
        <div className="ciel-bas">
          {kind === 'titres' && (
            <button type="button" className="pill plein" onClick={balade}>
              <PlayIcon /> Lancer la balade
            </button>
          )}
          <p className={`mono ${touched ? 'vu' : ''}`}>
            <span className="souris">Glisse pour te déplacer · molette pour plonger · clique une pochette</span>
            <span className="doigt">Glisse, pince pour plonger, touche une pochette</span>
          </p>
        </div>
      )}

      {item && (
        <aside className="ciel-fiche" key={focus} aria-label={K.name(item)}>
          <header className="ciel-fiche-tete">
            <button type="button" className="rond" onClick={() => step(-1)} disabled={ids.length < 2} aria-label="Précédent"><PrevIcon /></button>
            <span className="mono">{ids.indexOf(focus) + 1} / {ids.length}</span>
            <button type="button" className="rond" onClick={() => step(1)} disabled={ids.length < 2} aria-label="Suivant"><NextIcon /></button>
            <Link className="ciel-page" to={K.href(item)}>Ouvrir la page</Link>
            <button type="button" className="rond" onClick={() => setFocus(null)} aria-label="Revenir au ciel"><CloseIcon /></button>
          </header>
          <div className="ciel-fiche-corps">
            {kind === 'titres' && active && <p className="ciel-etape">{player.mode === 'library' ? 'Lecture du titre entier' : 'Extrait en cours, le suivant s’enchaîne'}</p>}
            {kind === 'titres' ? <TrackFiche item={item} queue={shown} /> : kind === 'albums' ? <AlbumFiche item={item} /> : <ArtistFiche item={item} />}
          </div>
        </aside>
      )}

      {/* Le même contenu en liens, pour le clavier et les lecteurs d'écran : chaque lien met sa pochette au point. */}
      <ul className="sr-only">
        {shown.map((x) => (
          <li key={K.id(x)}>
            <Link to={K.href(x)} onFocus={() => setFocus(K.id(x))}>{K.name(x)}, {K.sub(x)}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
