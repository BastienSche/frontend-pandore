/**
 * Le lecteur. Un seul élément <audio> pour toute l'app, branché sur un AnalyserNode
 * pour que les anneaux réagissent à la musique réellement jouée.
 *
 * Deux modes, comme dans le produit :
 *   - extrait : la lecture est bornée à la fenêtre du titre (`preview_start_time` + `preview_duration`) ;
 *   - bibliothèque : le titre est à toi (achat, album acheté, ou c'est le tien), lecture intégrale et déplacement libre.
 * Une écoute est comptée une fois par titre et par visite (`POST /plays`).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { audioUrl } from '../api/audio.js';
import { api } from '../lib/api.js';
import { previewWindow } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';

const PlayerContext = createContext(null);
export const usePlayer = () => useContext(PlayerContext);

const REPEAT = ['off', 'all', 'one'];
const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // préférence non mémorisée
  }
};
// Une fraction de seconde de silence : jouée dans le geste de l'utilisateur, elle autorise la lecture qui suit.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

export function PlayerProvider({ children }) {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const audioRef = useRef(null);
  const graphRef = useRef(null);
  const windowRef = useRef({ start: 0, end: 15, pending: true });
  const stateRef = useRef(null);
  const ticket = useRef(0);
  const counted = useRef(new Set());
  const [state, setState] = useState(() => ({ track: null, queue: [], playing: false, loading: false, error: '', mode: 'preview', repeat: REPEAT.includes(read('kloud_repeat')) ? read('kloud_repeat') : 'off', volume: Math.min(1, Math.max(0, Number(read('kloud_volume', '1')) || 0)) }));
  stateRef.current = state;

  if (!audioRef.current && typeof Audio !== 'undefined') {
    audioRef.current = new Audio();
    audioRef.current.preload = 'auto';
    audioRef.current.crossOrigin = 'anonymous'; // nécessaire pour analyser un son servi par une autre origine
  }

  /** Créé au premier clic : un AudioContext ne démarre pas sans geste de l'utilisateur. */
  const ensureGraph = useCallback(() => {
    if (graphRef.current || !audioRef.current) return graphRef.current;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
      ctx.createMediaElementSource(audioRef.current).connect(analyser);
      analyser.connect(ctx.destination);
      graphRef.current = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
    } catch {
      graphRef.current = null; // la lecture marche quand même, sans réaction visuelle
    }
    return graphRef.current;
  }, []);

  const start = useCallback(
    async (track, queue) => {
      const audio = audioRef.current;
      if (!audio || !track) return;
      // Si le titre est à l'utilisateur, on joue son fichier complet.
      const mine = authRef.current.ownedTrack(track.track_id) || (track.file_url ? track : null);
      const source = mine || track;
      if (!source.file_url && !source.preview_url) return;
      const id = (ticket.current += 1);
      windowRef.current = { start: 0, end: 15, pending: true };
      setState((s) => ({ ...s, track, queue: queue?.length ? queue : s.queue, playing: true, loading: true, error: '', mode: mine ? 'library' : 'preview' }));
      ensureGraph()?.ctx.resume();
      if (!audio.src) {
        audio.src = SILENCE;
        audio.play().catch(() => {});
      }
      try {
        const url = await audioUrl(source, Boolean(mine));
        if (ticket.current !== id) return;
        const { start: from, length } = previewWindow(source);
        windowRef.current = mine ? { start: 0, end: Infinity, pending: true, full: true } : { start: from, end: from + length, pending: true };
        audio.src = url;
        audio.load();
        await audio.play();
      } catch (err) {
        if (ticket.current === id) setState((s) => ({ ...s, playing: false, loading: false, error: err?.name === 'NotAllowedError' ? 'Clique sur lecture pour démarrer' : 'Lecture impossible' }));
      }
    },
    [ensureGraph],
  );

  const pause = useCallback(() => {
    ticket.current += 1;
    audioRef.current?.pause();
    setState((s) => ({ ...s, playing: false, loading: false }));
  }, []);

  const toggle = useCallback(
    (track, queue) => {
      const s = stateRef.current;
      const audio = audioRef.current;
      const target = track || s.track;
      if (!target) return undefined;
      const same = s.track?.track_id === target.track_id;
      if (same && s.playing) return pause();
      const w = windowRef.current;
      // Reprise là où on s'était arrêté, sauf si le titre vient d'être acheté (on repart alors sur le fichier complet).
      const upgraded = same && s.mode === 'preview' && authRef.current.ownedTrack(target.track_id);
      if (same && !w.pending && !upgraded && audio.currentTime < w.end - 0.2) {
        ensureGraph()?.ctx.resume();
        audio.play().then(() => setState((v) => ({ ...v, playing: true, error: '' }))).catch(() => {});
        return undefined;
      }
      return start(target, queue);
    },
    [ensureGraph, pause, start],
  );

  const step = useCallback(
    (dir, auto = false) => {
      const s = stateRef.current;
      const audio = audioRef.current;
      if (dir < 0 && !auto && audio && audio.currentTime - windowRef.current.start > 2) {
        audio.currentTime = windowRef.current.start; // « précédent » revient d'abord au début
        return undefined;
      }
      const i = s.queue.findIndex((t) => t.track_id === s.track?.track_id);
      const atEnd = i === s.queue.length - 1;
      if (auto && (s.queue.length < 2 || (atEnd && s.repeat === 'off'))) return pause();
      if (s.queue.length < 2) return undefined;
      const next = s.queue[(i + dir + s.queue.length) % s.queue.length];
      if (s.playing || auto) return start(next);
      return setState((v) => ({ ...v, track: next }));
    },
    [pause, start],
  );

  /** Prépare un titre dans le lecteur sans lancer le son. */
  const cue = useCallback((track, queue) => {
    setState((s) => (s.track ? s : { ...s, track, queue: queue || [] }));
    // On prépare son extrait pendant que la page se pose : le premier clic démarre tout de suite.
    setTimeout(() => audioUrl(track, false).catch(() => {}), 1200);
  }, []);

  const seek = useCallback((fraction) => {
    const w = windowRef.current;
    const audio = audioRef.current;
    if (!audio || w.pending || !Number.isFinite(w.end)) return;
    audio.currentTime = w.start + Math.min(0.999, Math.max(0, fraction)) * (w.end - w.start);
  }, []);
  const setVolume = useCallback((volume) => {
    const v = Math.min(1, Math.max(0, volume));
    write('kloud_volume', String(v));
    setState((s) => ({ ...s, volume: v }));
  }, []);
  const cycleRepeat = useCallback(() => {
    setState((s) => {
      const repeat = REPEAT[(REPEAT.indexOf(s.repeat) + 1) % REPEAT.length];
      write('kloud_repeat', repeat);
      return { ...s, repeat };
    });
  }, []);

  // Volume effectif : plafonné si « normaliser le volume » est activé dans les réglages.
  const normalize = auth.settings ? auth.settings.normalize_volume : false;
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = state.volume * (normalize ? 0.82 : 1);
  }, [state.volume, normalize]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const done = () => {
      const w = windowRef.current;
      if (stateRef.current.repeat === 'one') {
        audio.currentTime = w.start;
        audio.play().catch(() => {});
      } else if (authRef.current.settings?.autoplay === false) pause(); // « Lecture automatique » coupée dans les réglages
      else step(1, true);
    };
    const onMeta = () => {
      const w = windowRef.current;
      if (audio.src === SILENCE || !Number.isFinite(audio.duration)) return;
      const total = audio.duration;
      if (w.full) Object.assign(w, { start: 0, end: total });
      // `preview_url` est tantôt le fichier complet, tantôt un clip déjà découpé : on s'adapte.
      else if (total < w.start + 2) Object.assign(w, { start: 0, end: Math.min(w.end - w.start, total) });
      else w.end = Math.min(w.end, total);
      w.pending = false;
      if (w.start > 0) audio.currentTime = w.start;
    };
    const onTime = () => {
      const w = windowRef.current;
      if (!w.pending && !w.full && audio.currentTime >= w.end) done();
    };
    const onPlaying = () => {
      if (audio.src === SILENCE) return;
      setState((s) => ({ ...s, loading: false }));
      const t = stateRef.current.track;
      if (t && !counted.current.has(t.track_id)) {
        counted.current.add(t.track_id);
        api.post('/plays', null, { track_id: t.track_id, duration_sec: Math.round(previewWindow(t).length) }).catch(() => {});
      }
    };
    const onEnded = () => audio.src !== SILENCE && done();
    const onError = () => audio.src !== SILENCE && setState((s) => ({ ...s, playing: false, loading: false, error: 'Audio indisponible' }));
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [step, pause]);

  /** Position dans la fenêtre de lecture, lue à la demande (pas d'état React à 60 images/s). */
  const position = useCallback(() => {
    const w = windowRef.current;
    if (w.pending || !Number.isFinite(w.end)) return { elapsed: 0, total: w.full ? 0 : Math.max(1, w.end - w.start) };
    const total = Math.max(1, w.end - w.start);
    return { elapsed: Math.min(total, Math.max(0, (audioRef.current?.currentTime || 0) - w.start)), total };
  }, []);

  /** [graves, médiums] entre 0 et 1, zéro quand rien ne joue. */
  const levels = useCallback(() => {
    const g = graphRef.current;
    if (!g || !stateRef.current.playing) return [0, 0];
    g.analyser.getByteFrequencyData(g.data);
    let bass = 0;
    let mid = 0;
    for (let i = 1; i < 6; i += 1) bass += g.data[i];
    for (let i = 10; i < 60; i += 1) mid += g.data[i];
    return [bass / 5 / 255, mid / 50 / 255];
  }, []);

  /** Cinq bandes de fréquences entre 0 et 1, du grave à l'aigu, pour le spectre du lecteur. */
  const bands = useCallback(() => {
    const g = graphRef.current;
    const edges = [1, 4, 9, 20, 45, 110];
    if (!g || !stateRef.current.playing) return [0, 0, 0, 0, 0];
    g.analyser.getByteFrequencyData(g.data);
    return edges.slice(0, 5).map((from, i) => {
      let sum = 0;
      for (let k = from; k < edges[i + 1]; k += 1) sum += g.data[k];
      return sum / (edges[i + 1] - from) / 255;
    });
  }, []);

  const value = useMemo(
    () => ({ ...state, toggle, pause, next: () => step(1), previous: () => step(-1), cue, seek, setVolume, cycleRepeat, position, levels, bands }),
    [state, toggle, pause, step, cue, seek, setVolume, cycleRepeat, position, levels, bands],
  );
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}
