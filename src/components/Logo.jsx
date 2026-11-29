/** Les logos en ligne, tirés des mêmes tracés que les fichiers de public/brand. */
import { cloudPath, HALF_W, HALF_H } from '../lib/cloud.js';
import { WORD } from '../brand/paths.js';

const U = 100;
const BOX = `${-HALF_W * U - 8} ${-HALF_H * U - 8} ${HALF_W * U * 2 + 16} ${HALF_H * U * 2 + 16}`;
const SYMBOL = [
  [1, 0, 'var(--os)'],
  [0.64, 0.5, 'var(--ambre)'],
  [0.3, 1, 'var(--accent)'],
].map(([s, m, c]) => ({ d: cloudPath(s, m, U), c }));
const [x1, y1, x2, y2] = WORD.box;

export function Symbol(props) {
  return (
    <svg viewBox={BOX} aria-hidden="true" {...props}>
      {SYMBOL.map((r) => (
        <path key={r.c} d={r.d} fill="none" stroke={r.c} strokeWidth="13" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function Wordmark(props) {
  return (
    <svg viewBox={`${x1} ${y1} ${x2 - x1} ${y2 - y1}`} role="img" aria-label="Kloud" {...props}>
      <path d={WORD.d} fill="currentColor" />
    </svg>
  );
}

/** Le mot entouré de ses courbes de niveau (pied de page). */
export function Contours(props) {
  const halo = [
    [30, 'url(#kloud-deg)'],
    [25, 'var(--nuit)'],
    [20, 'url(#kloud-deg)'],
    [15, 'var(--nuit)'],
    [10, 'var(--os)'],
    [5, 'var(--nuit)'],
  ];
  return (
    <svg viewBox={`${x1 - 18} ${y1 - 18} ${x2 - x1 + 36} ${y2 - y1 + 36}`} aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="kloud-deg" gradientUnits="userSpaceOnUse" x1={x1} x2={x2} y1="0" y2="0">
          <stop offset="0" stopColor="var(--ambre)" />
          <stop offset="1" stopColor="var(--braise)" />
        </linearGradient>
      </defs>
      {halo.map(([w, c]) => (
        <path key={w} d={WORD.d} fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round" />
      ))}
      <path d={WORD.d} fill="var(--os)" />
    </svg>
  );
}
