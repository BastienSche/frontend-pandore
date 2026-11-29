import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { createAmbient } from '../three/ambient.js';
import { LEVELS } from '../three/journey.js';
import { watchContext } from '../three/quality.js';
import { THEME } from '../lib/theme.js';

/**
 * Le tunnel en fond des pages intérieures. Chaque changement de page déclenche une plongée.
 * Purement décoratif : sans WebGL, la page reste sur son fond uni.
 */
// Sur une palette claire, les anneaux colorés ressortent bien plus que sur fond sombre : on les voile davantage.
const FORCE = THEME.light ? 0.45 : 1;

export default function AmbientGL() {
  const canvas = useRef(null);
  const live = useRef(null);
  live.current = usePlayer();
  const { pathname } = useLocation();
  // Pages où l'on lit des listes en écoutant (bibliothèque) : le fond ne suit pas le son, il reste calme.
  const calm = useRef(false);
  calm.current = /^\/library/.test(pathname);
  const warp = useRef(1); // on arrive en plongeant
  const jumped = useRef(false); // le défilement vient d'être remis en haut : ne pas le compter comme un recul
  const [gen, setGen] = useState(0); // reconstruction de la scène après une perte du contexte WebGL

  useEffect(() => {
    warp.current = 1;
    jumped.current = true;
  }, [pathname]);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let scene;
    try {
      scene = createAmbient(canvas.current);
    } catch {
      canvas.current.hidden = true;
      return undefined;
    }
    let lost = false;
    const unwatch = watchContext(canvas.current, { onLost: () => (lost = true), onRestored: () => setGen((g) => g + 1), onGiveUp: () => canvas.current && (canvas.current.hidden = true) });
    // Ne redimensionner que si la largeur change ou si la hauteur bouge vraiment (le canevas s'étire en CSS).
    let size = [0, 0];
    const fit = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w === size[0] && Math.abs(h - size[1]) < 140) return;
      size = [w, h];
      scene.resize(w, h);
    };
    fit();
    window.addEventListener('resize', fit);
    const target = [0, 0];
    const pointer = [0, 0];
    const onMove = (e) => {
      target[0] = (e.clientX / window.innerWidth) * 2 - 1;
      target[1] = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const levels = new Float32Array(LEVELS);
    const history = new Float32Array(64);
    let travel = 0;
    let lastScroll = window.scrollY;
    let last = performance.now();
    let raf;
    const frame = (ms) => {
      if (!canvas.current) return; // la page a changé entre-temps
      if (!still) raf = requestAnimationFrame(frame);
      if (lost) return;
      const dt = Math.min(0.08, (ms - last) / 1000);
      last = ms;
      if ('ciel' in document.documentElement.dataset) return; // Découvrir a sa propre scène : on ne dessine pas dessous
      const time = ms / 1000;
      pointer[0] += (target[0] - pointer[0]) * 0.04;
      pointer[1] += (target[1] - pointer[1]) * 0.04;
      const p = live.current;
      const sounding = p.playing && !calm.current;
      const [bass, mid] = sounding ? p.levels() : [0, 0];
      history.copyWithin(1, 0);
      history[0] = bass;
      for (let i = 0; i < LEVELS; i += 1) {
        const idle = still ? 0 : 0.1 * (0.5 + 0.5 * Math.sin(time * 0.8 - i * 0.35));
        // En fond, le son reste discret : le texte doit rester lisible par-dessus.
        levels[i] += ((sounding ? history[Math.min(63, i * 2)] * 0.55 + mid * 0.15 : idle) - levels[i]) * 0.35;
      }
      // Avance : lente en continu, poussée par le défilement, et brutale pendant une plongée.
      const w = still ? 0 : warp.current;
      const scrolled = jumped.current ? 0 : window.scrollY - lastScroll;
      jumped.current = false;
      lastScroll = window.scrollY;
      travel += dt * (0.06 + w * w * 26) + Math.max(0, scrolled) * 0.004 + Math.min(0, scrolled) * 0.002;
      warp.current *= Math.exp(-dt * 2.6);
      if (warp.current < 0.002) warp.current = 0;
      scene.render({ time, travel: still ? 0 : travel, levels, warp: w, pointer: still ? [0, 0] : pointer });
      canvas.current.style.opacity = ((0.36 + w * 0.5) * FORCE).toFixed(3);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      window.removeEventListener('pointermove', onMove);
      unwatch();
      scene.dispose();
    };
  }, [gen]);

  return <canvas className="ambiance" ref={canvas} aria-hidden="true" />;
}
