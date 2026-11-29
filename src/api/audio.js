/**
 * L'audio d'essais. Aucun fichier n'est livré avec l'app : chaque titre de démonstration est
 * composé puis rendu en WAV dans le navigateur (OfflineAudioContext), à partir de son tempo et
 * de sa note de base. On obtient un vrai fichier : lecture, extrait borné, analyse du son, téléchargement.
 * Un titre déposé par un artiste est lu depuis IndexedDB.
 */
import { getFile } from './db.js';
import { getToken, mediaUrl } from '../lib/api.js';
import { hash } from '../lib/format.js';

const RATE = 22050; // suffisant pour une démo, et deux fois plus rapide à rendre
const CHORDS = [[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 19]];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// Ce qui joue selon le genre : [pied, charley, basse, arpège, nappe]
const KIT = { Ambient: [0, 0, 0.5, 0.6, 1.4], Chanson: [0, 0.3, 0.7, 1, 1], Jazz: [0.25, 0.8, 1, 0.8, 0.8], 'R&B': [0.8, 0.6, 1, 0.5, 1.1], Rap: [1, 0.9, 1.2, 0.3, 0.7], Techno: [1.2, 1, 1, 0.7, 0.5] };

function wav(buffer) {
  const data = buffer.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  out.setUint32(4, 36 + data.length * 2, true);
  str(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, buffer.sampleRate, true);
  out.setUint32(28, buffer.sampleRate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, 'data');
  out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i += 1) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true);
  return new Blob([out], { type: 'audio/wav' });
}

/** `upTo` : ne rendre que le début du titre (un extrait n'a pas besoin du reste). */
async function compose(track, upTo) {
  const whole = Math.min(90, Math.max(20, Number(track.duration) || 45));
  const seconds = Math.min(whole, upTo || whole);
  const tail = seconds < whole ? 0.4 : 3; // un extrait se coupe net, un titre entier se termine en fondu
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(1, Math.ceil(RATE * seconds), RATE);
  const seed = hash(track.track_id);
  const bpm = Number(track.bpm) || 96;
  const root = Number(track.root) || 55;
  const [kick, hat, bass, arp, pad] = KIT[track.genre] || [1, 0.7, 1, 1, 1];
  const shift = seed % 4;
  const step = 60 / bpm / 4;

  const out = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp);
  comp.connect(ctx.destination);
  out.gain.setValueAtTime(0, 0);
  out.gain.linearRampToValueAtTime(0.85, 1.5);
  out.gain.setValueAtTime(0.85, seconds - tail);
  out.gain.linearRampToValueAtTime(0, seconds - 0.1);
  const echo = ctx.createDelay(1);
  echo.delayTime.value = (60 / bpm) * 0.75;
  const back = ctx.createGain();
  back.gain.value = 0.36;
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  echo.connect(back);
  back.connect(echo);
  echo.connect(wet);
  wet.connect(out);
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 900 + (seed % 5) * 120;
  warm.connect(out);
  const noise = ctx.createBuffer(1, RATE * 0.2, RATE);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i += 1) n[i] = Math.random() * 2 - 1;

  const note = (type, f, t, len, gain, to, detune = 0, attack = 0.006) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(to);
    o.start(t);
    o.stop(t + len + 0.05);
    return g;
  };

  for (let s = 0, t = 0.05; t < seconds - 1; s += 1, t += step) {
    const beat = s % 16;
    const bar = Math.floor(s / 16);
    const chord = CHORDS[(bar + shift) % 4];
    const full = bar >= 2; // deux mesures d'introduction, sans rythmique
    if (full && kick && beat % 4 === 0) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      g.gain.setValueAtTime(0.95 * kick, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.35);
    }
    if (full && hat && (beat % 4 === 2 || beat % 2 === 1)) {
      const src = ctx.createBufferSource();
      const hp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = noise;
      hp.type = 'highpass';
      hp.frequency.value = 7500;
      g.gain.setValueAtTime((beat % 4 === 2 ? 0.16 : 0.05) * hat, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(t);
      src.stop(t + 0.1);
    }
    if (beat === 0) chord.forEach((c, i) => note('sawtooth', hz(root + c), t, step * 17, 0.055 * pad, warm, i % 2 ? 7 : -7, 0.3));
    if (full && bass && (beat === 0 || beat === 6 || beat === 10)) note('triangle', hz(root - 24 + chord[0]), t, step * 3.5, 0.34 * bass, out);
    if (arp && beat % 2 === 0) note('triangle', hz(root + 12 + chord[(beat / 2 + (seed % 3)) % 4] + (beat % 8 === 6 ? 12 : 0)), t, 0.28, 0.11 * arp, out).connect(echo);
  }
  return wav(await ctx.startRendering());
}

const cache = new Map(); // référence → URL d'objet, limité aux derniers titres joués
function remember(ref, url) {
  cache.set(ref, url);
  if (cache.size > 8) {
    const [oldest, oldUrl] = cache.entries().next().value;
    URL.revokeObjectURL(oldUrl);
    cache.delete(oldest);
  }
  return url;
}

/** Un fichier servi par le vrai back (`/api/files/audio/...`) plutôt que composé ou déposé ici. */
const served = (ref) => ref.startsWith('/') || /^https?:/i.test(ref);

/** Le fichier audio d'un titre, sous forme de Blob. `upTo` limite le rendu des titres générés. */
export async function audioBlob(track, upTo) {
  const ref = track.file_url || track.preview_url || '';
  if (served(ref)) {
    // Téléchargement : le jeton part dans l'en-tête, jamais dans un lien.
    const res = await fetch(mediaUrl(ref), { headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {} });
    if (!res.ok) throw new Error(res.status === 403 ? 'Achat requis pour le fichier complet' : 'Fichier indisponible');
    return res.blob();
  }
  if (ref.startsWith('idb://')) {
    const blob = await getFile(ref.slice(6));
    if (!blob) throw new Error('Fichier audio introuvable sur cet appareil');
    return blob;
  }
  return compose(track, upTo);
}

/**
 * Une URL lisible par un élément <audio>.
 * `full` = le titre entier (bibliothèque) ; sinon seulement ce qu'il faut pour l'extrait.
 */
export async function audioUrl(track, full = true) {
  const ref = (full && track.file_url) || track.preview_url || track.file_url || '';
  if (!ref) throw new Error('Ce titre n’a pas d’audio');
  if (/^(blob:|data:)/.test(ref)) return ref;
  if (served(ref)) {
    // Un élément <audio> ne peut pas envoyer d'en-tête : le fichier complet se demande avec `?token=`.
    const url = mediaUrl(ref);
    return full && track.file_url && getToken() ? `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(getToken())}` : url;
  }
  const key = `${ref}|${full ? 'entier' : 'extrait'}`;
  if (cache.has(key)) return cache.get(key);
  if (!full && cache.has(`${ref}|entier`)) return cache.get(`${ref}|entier`);
  const upTo = full ? undefined : (Number(track.preview_start_time) || 0) + (Number(track.preview_duration) || 15) + 1;
  return remember(key, URL.createObjectURL(await audioBlob(track, upTo)));
}
