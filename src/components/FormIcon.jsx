import { cloudPath } from '../lib/cloud.js';

// Deux tours et demi de spirale, du centre vers le bord.
const SPIRAL_ICON = Array.from({ length: 61 }, (_, i) => {
  const a = (i / 60) * Math.PI * 5 - 1.2;
  const r = 0.8 + (i / 60) * 8.6;
  return `${i ? 'L' : 'M'}${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
}).join('');

/** Pictogrammes des formations, pour le rail. */
export default function FormIcon({ name }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {name === 'nuage' && <path {...common} transform="translate(12 12)" d={cloudPath(1, 0.3, 7.4)} />}
      {name === 'genres' && <g {...common}><circle cx="8" cy="9" r="4.6" /><circle cx="17.5" cy="15.5" r="3.4" /><circle cx="17" cy="6" r="1.8" /></g>}
      {name === 'artistes' && <g {...common}><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" /><ellipse cx="12" cy="12" rx="9.5" ry="5.4" transform="rotate(-24 12 12)" /><circle cx="19.6" cy="7.4" r="1.4" fill="currentColor" stroke="none" /></g>}
      {name === 'spirale' && <path {...common} d={SPIRAL_ICON} />}
      {name === 'liste' && <g {...common}><rect x="4" y="4" width="6.6" height="6.6" rx="1.6" /><rect x="13.4" y="4" width="6.6" height="6.6" rx="1.6" /><rect x="4" y="13.4" width="6.6" height="6.6" rx="1.6" /><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="1.6" /></g>}
    </svg>
  );
}
