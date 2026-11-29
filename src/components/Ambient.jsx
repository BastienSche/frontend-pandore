import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { MOBILE } from '../lib/device.js';
import { Symbol } from './Logo.jsx';
import Safe from './Safe.jsx';

// Le tunnel en fond n'est téléchargé que sur ordinateur.
const AmbientGL = lazy(() => import('./AmbientGL.jsx'));

/** Le fond sans 3D : le symbole en grand, voilé, qui ne bouge qu'avec le son. Rien ne tourne au repos. */
function Plate({ calm }) {
  return (
    <div className="ambiance-plate" data-pulse={calm ? undefined : ''} style={calm ? { '--bass': 0, '--mid': 0 } : undefined} aria-hidden="true">
      <Symbol />
    </div>
  );
}

/**
 * Le fond des pages intérieures. Sur ordinateur, le tunnel 3D ; sur téléphone, sans WebGL ou si la 3D plante,
 * un fond fixe qui ne coûte rien.
 */
export default function Ambient() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const calm = /^\/library/.test(useLocation().pathname); // la bibliothèque : fond immobile, même avec la musique
  if (MOBILE || still) return <Plate calm={calm} />;
  return (
    <Safe fallback={<Plate calm={calm} />}>
      <Suspense fallback={null}>
        <AmbientGL />
      </Suspense>
    </Safe>
  );
}
