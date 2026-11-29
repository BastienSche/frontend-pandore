/**
 * Empreinte : pochette générée quand un titre n'a pas de visuel (ou qu'il ne charge pas).
 * Même famille de courbes de niveau que le hero, dessinée à partir de l'identifiant.
 */
import { imageUrl } from './api.js';
import { hash } from './format.js';
import { THEME } from './theme.js';
import { cloudPath, HALF_W } from './cloud.js';

// Des teintes variées : dans la démo, toutes les pochettes sont des empreintes, elles doivent se distinguer.
const HUES = [12, 28, 44, 346, 318, 262, 205, 160];
const cache = new Map();

function rng(seed) {
  let g = seed;
  return () => {
    g |= 0;
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fingerprint(id, size = 360) {
  const key = `${id}:${size}`;
  if (cache.has(key)) return cache.get(key);
  const seed = hash(id);
  const r = rng(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const h = HUES[seed % HUES.length];
  const bg = g.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, `hsl(${h} 46% 13%)`);
  bg.addColorStop(1, `hsl(${h + 26} 62% 27%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  const cx = size * (0.3 + r() * 0.4);
  const cy = size * (0.3 + r() * 0.4);
  const lobes = 2 + Math.floor(r() * 4);
  const f1 = r() * 6.28;
  const f2 = r() * 6.28;
  const a1 = 0.1 + r() * 0.16;
  const a2 = 0.05 + r() * 0.1;
  g.lineWidth = size * 0.013;
  for (let i = 16; i >= 1; i -= 1) {
    const R = size * 0.062 * i;
    g.beginPath();
    for (let s = 0; s <= 96; s += 1) {
      const th = (s / 96) * 6.2832;
      const rr = R * (1 + a1 * Math.sin(lobes * th + f1 + i * 0.12) + a2 * Math.sin((lobes + 1) * th + f2));
      g[s ? 'lineTo' : 'moveTo'](cx + Math.cos(th) * rr, cy + Math.sin(th) * rr);
    }
    g.strokeStyle = `hsl(${h + i * 3} 85% ${84 - i * 1.5}% / ${Math.max(0.1, 1 - i * 0.055)})`;
    g.stroke();
  }
  const url = canvas.toDataURL('image/jpeg', 0.86);
  cache.set(key, url);
  return url;
}

/**
 * Avatar par défaut : un masque dessiné en courbes de niveau, comme une carte topographique de visage.
 * Un relief (front, arcades, arête du nez, creux des yeux, bouche) est calculé sur une grille, puis ses lignes
 * de niveau sont tracées aux couleurs de la palette, avec un petit nuage Kloud en guise de troisième œil.
 * Chaque compte a sa variante (ondulation des lignes, écart et inclinaison des yeux, ordre des couleurs),
 * toujours dans le thème. Il est remplacé dès que la personne met sa photo.
 */
export function portrait(id, size = 240) {
  const key = `masque:${id}:${size}`;
  if (cache.has(key)) return cache.get(key);
  const seed = hash(String(id || 'kloud'));
  const r = rng(seed);
  const lobes = 3 + Math.floor(r() * 3);
  const phase = r() * 6.28;
  const swirl = 0.035 + r() * 0.04;
  const eyeX = 0.23 + r() * 0.07;
  const tilt = (r() - 0.5) * 0.1;
  const wide = 0.56 + r() * 0.1; // visage plus ou moins large
  // Deux ou trois motifs propres à chacun (spirales sur les joues ou le front), comme des peintures de masque.
  const marks = Array.from({ length: 2 + Math.floor(r() * 2) }, () => [(r() - 0.5) * 0.6, -0.26 + r() * 0.56, (r() > 0.45 ? 1 : -1) * (0.16 + r() * 0.18), 0.09 + r() * 0.09]);
  const inks = [THEME.ambre, THEME.braise, THEME.accent];
  const shift = seed % 3;

  // Relief du masque en coordonnées normalisées (u, v) dans [-1, 1], v vers le bas.
  const height = (u, v) => {
    const a = Math.atan2(v, u);
    const wob = 1 + swirl * Math.sin(lobes * a + phase); // les lignes ondulent comme les courbes du nuage
    const sy = v > 0 ? 0.84 - v * 0.16 : 0.84; // menton un peu plus étroit
    const e = ((u / wide) ** 2 + ((v - 0.04) / sy) ** 2) * wob;
    // Dehors, la valeur continue de descendre : le contour (niveau 0) reste une courbe lisse.
    if (e >= 1) return 1 - e;
    let h = (1 - e) ** 1.5; // relief bombé : les lignes se répartissent sur tout le visage
    for (const [mu, mv, amp, rad] of marks) h += amp * Math.exp(-(((u - mu) / rad) ** 2) - ((v - mv) / rad) ** 2);
    h += 0.22 * Math.exp(-((u / 0.09) ** 2) - ((v - 0.08) / 0.34) ** 2); // arête du nez
    for (const s of [-1, 1]) {
      const ex = s * eyeX;
      const ey = -0.06 + s * tilt;
      h += 0.1 * Math.exp(-(((u - ex) / 0.2) ** 2) - ((v - ey + 0.16) / 0.07) ** 2); // arcade
      h -= 0.62 * Math.exp(-(((u - ex) / 0.13) ** 2) - ((v - ey) / 0.065) ** 2); // creux de l'œil
    }
    h -= 0.24 * Math.exp(-((u / 0.2) ** 2) - ((v - 0.46) / 0.035) ** 2); // bouche
    return h;
  };

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const bg = g.createRadialGradient(size / 2, size * 0.4, size * 0.05, size / 2, size / 2, size * 0.75);
  bg.addColorStop(0, THEME.encre2);
  bg.addColorStop(1, THEME.encre);
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);

  // Lignes de niveau (carrés marchants) sur une grille.
  const N = 120;
  const span = 0.98; // le masque remplit presque l'avatar
  const at = (i) => (i / N) * 2 * span - span;
  const field = new Float32Array((N + 1) * (N + 1));
  let top = 0;
  for (let j = 0; j <= N; j += 1) {
    for (let i = 0; i <= N; i += 1) {
      const h = height(at(i), at(j));
      field[j * (N + 1) + i] = h;
      if (h > top) top = h;
    }
  }
  const px = (t) => ((t + span) / (2 * span)) * size;
  const levels = 12;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let k = 0; k < levels; k += 1) {
    const level = (k / levels) * top * 0.98; // de la bordure jusqu'au sommet : pas d'aplat vide au centre
    g.beginPath();
    for (let j = 0; j < N; j += 1) {
      for (let i = 0; i < N; i += 1) {
        const v0 = field[j * (N + 1) + i];
        const v1 = field[j * (N + 1) + i + 1];
        const v2 = field[(j + 1) * (N + 1) + i + 1];
        const v3 = field[(j + 1) * (N + 1) + i];
        const c = (v0 > level ? 1 : 0) | (v1 > level ? 2 : 0) | (v2 > level ? 4 : 0) | (v3 > level ? 8 : 0);
        if (c === 0 || c === 15) continue;
        const lerp = (a, b) => (level - a) / (b - a);
        const pts = [
          [at(i) + lerp(v0, v1) * (at(i + 1) - at(i)), at(j)], // haut
          [at(i + 1), at(j) + lerp(v1, v2) * (at(j + 1) - at(j))], // droite
          [at(i) + lerp(v3, v2) * (at(i + 1) - at(i)), at(j + 1)], // bas
          [at(i), at(j) + lerp(v0, v3) * (at(j + 1) - at(j))], // gauche
        ];
        const SEGS = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[0, 3]] };
        for (const [p, q] of SEGS[c]) {
          g.moveTo(px(pts[p][0]), px(pts[p][1]));
          g.lineTo(px(pts[q][0]), px(pts[q][1]));
        }
      }
    }
    // Le contour du masque en crème, puis les courbes en ambre, braise, accent qui alternent.
    g.strokeStyle = k === 0 ? THEME.os : inks[(k + shift) % 3];
    g.globalAlpha = k === 0 ? 0.95 : 0.55 + 0.45 * (k / levels);
    g.lineWidth = size * (k === 0 ? 0.016 : 0.0105);
    g.stroke();
  }
  g.globalAlpha = 1;

  // Les yeux : deux fentes sombres au fond des creux (le ton le plus foncé de la palette, clair ou sombre).
  const dark = (h) => { const [r1, g1, b1] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return r1 * 0.3 + g1 * 0.59 + b1 * 0.11; };
  g.fillStyle = dark(THEME.nuit) < dark(THEME.os) ? THEME.nuit : THEME.os;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(px(s * eyeX), px(-0.06 + s * tilt), size * 0.055, size * 0.02, s * tilt * 2, 0, Math.PI * 2);
    g.fill();
  }
  // Le troisième œil : le petit nuage Kloud au milieu du front.
  g.save();
  g.translate(px(0), px(-0.42));
  g.lineWidth = size * 0.011;
  g.strokeStyle = THEME.os;
  g.stroke(new Path2D(cloudPath(1, 0.3, (size * 0.055) / HALF_W)));
  g.strokeStyle = THEME.accent;
  g.stroke(new Path2D(cloudPath(0.45, 1, (size * 0.055) / HALF_W)));
  g.restore();

  const url = canvas.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/**
 * La photo choisie par la personne, ou rien. Les masques (/avatars/mask-…) ne comptent pas : sur le vrai Kloud,
 * chaque compte en reçoit un d'office ; ici, l'avatar de base est le masque en courbes de niveau.
 */
export const customAvatar = (who) => [who?.avatar_url, who?.picture].map((u) => String(u || '').trim()).find((u) => u && !u.includes('/avatars/mask-')) || '';

/** Photo choisie, sinon le masque en courbes de niveau, aux couleurs du thème. */
export const artistAvatar = (artist) => imageUrl(customAvatar(artist), 256) || portrait(artist?.user_id || artist?.artist_id || artist?.artist_name || 'artiste', 240);
