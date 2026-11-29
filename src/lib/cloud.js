/**
 * La forme du nuage Kloud, partagée par les logos (scripts/build-brand.mjs) et le hero 3D.
 * Union de cercles, lue en polaire depuis le centre puis adoucie : on obtient un rayon par angle,
 * donc des anneaux concentriques faciles à mettre à l'échelle et à déformer.
 */
export const SEG = 300;
export const FLAT = 0.72;
const CX = 0.05;
const CY = 0.14;
/** Demi-largeur et demi-hauteur du nuage à l'échelle 1. */
export const HALF_W = 1.43;
export const HALF_H = 0.68;
/** Le point d'où partent les rayons, dans le repère des anneaux à l'échelle 1. */
export const ORIGIN = [-CX, -CY * FLAT];

const CIRCLES = [
  [0.05, 0.28, 0.8],
  [-0.82, -0.05, 0.56],
  [0.88, 0, 0.6],
  [-0.35, -0.22, 0.58],
  [0.38, -0.22, 0.58],
  [0.55, 0.45, 0.5],
];

function ray(th) {
  const dx = Math.cos(th);
  const dy = Math.sin(th);
  let m = 0;
  for (const [cx, cy, r] of CIRCLES) {
    const b = dx * cx + dy * cy;
    const d = b * b - (cx * cx + cy * cy) + r * r;
    if (d >= 0) m = Math.max(m, b + Math.sqrt(d));
  }
  return m;
}

function smooth(values, k, passes) {
  let s = values.slice();
  for (let p = 0; p < passes; p += 1) {
    const out = new Array(SEG);
    for (let i = 0; i < SEG; i += 1) {
      let t = 0;
      for (let j = -k; j <= k; j += 1) t += s[(i + j + SEG) % SEG];
      out[i] = t / (2 * k + 1);
    }
    s = out;
  }
  return s;
}

const RAW = Array.from({ length: SEG }, (_, k) => ray((k / SEG) * Math.PI * 2));
const SHARP = smooth(RAW, 3, 3);
const SOFT = smooth(RAW, 26, 3);

/**
 * Ligne médiane d'un anneau.
 * @param {number} scale  taille (1 = anneau extérieur)
 * @param {number} round  0 = nuage net, 1 = galet (les anneaux intérieurs s'arrondissent)
 * @returns {Array<[number, number, number]>} [x, y, angle], y vers le haut
 */
export function cloudPoints(scale = 1, round = 0) {
  const m = Math.min(1, Math.max(0, round));
  const pts = [];
  for (let k = 0; k < SEG; k += 1) {
    const th = (k / SEG) * Math.PI * 2;
    const r = SHARP[k] * (1 - m) + SOFT[k] * m;
    pts.push([(Math.cos(th) * r - CX) * scale, (Math.sin(th) * r - CY) * FLAT * scale, th]);
  }
  return pts;
}

/** Même anneau en chemin SVG (y vers le bas), avec un facteur d'unité. */
export function cloudPath(scale = 1, round = 0, unit = 1, digits = 2) {
  return (
    cloudPoints(scale, round)
      .map((p, i) => `${i ? 'L' : 'M'}${(p[0] * unit).toFixed(digits)} ${(-p[1] * unit).toFixed(digits)}`)
      .join('') + 'Z'
  );
}
