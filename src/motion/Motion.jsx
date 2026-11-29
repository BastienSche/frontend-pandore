/**
 * Le socle d'animation des pages intérieures. Un seul composant, monté une fois, qui fait vivre
 * trois attributs posés dans les écrans :
 *
 *   data-rv     l'élément apparaît quand il entre à l'écran (en cascade s'ils arrivent ensemble)
 *   data-tilt   l'élément s'incline en 3D sous le curseur (variables --tx / --ty, de -0.5 à 0.5)
 *   data-pulse  l'élément reçoit le son en direct (variables --bass / --mid, de 0 à 1)
 *
 * Les écrans n'ont donc aucune logique d'animation : ils posent un attribut, le CSS fait le reste.
 * Rien ne tourne si le système demande moins d'animations.
 */
import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../audio/Player.jsx';
import { MOBILE } from '../lib/device.js';

export default function Motion() {
  const player = usePlayer();
  const live = useRef(player);
  live.current = player;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const root = document.documentElement;
    root.classList.add('anime');

    // --- apparitions
    const io = new IntersectionObserver(
      (entries) => {
        let n = 0;
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.style.setProperty('--d', `${Math.min(n, 12) * 60}ms`);
          n += 1;
          e.target.classList.add('vu');
          io.unobserve(e.target);
        });
      },
      { rootMargin: '0px 0px -5% 0px', threshold: 0.05 },
    );
    const scan = (node) => {
      if (node.nodeType !== 1) return;
      if (node.matches('[data-rv]:not(.vu)')) io.observe(node);
      node.querySelectorAll('[data-rv]:not(.vu)').forEach((el) => io.observe(el));
    };
    scan(document.body);
    const mo = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(scan)));
    mo.observe(document.body, { childList: true, subtree: true });

    // --- inclinaison sous le curseur (le curseur lui-même reste celui du système)
    const fine = window.matchMedia('(pointer: fine)').matches;
    let tilted = null;
    const onMove = (e) => {
      const el = e.target.closest?.('[data-tilt]') || null;
      if (tilted && tilted !== el) {
        tilted.style.removeProperty('--tx');
        tilted.style.removeProperty('--ty');
      }
      if (el) {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--tx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        el.style.setProperty('--ty', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      }
      tilted = el;
    };
    if (fine) window.addEventListener('pointermove', onMove, { passive: true });

    // --- son en direct
    let raf;
    let bass = 0;
    let mid = 0;
    let quiet = true;
    let skip = false;
    let pulsing = [];
    let listed = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      // Sur téléphone, 30 mises à jour par seconde suffisent : chacune recalcule le style des cartes en vue.
      if (MOBILE && (skip = !skip)) return;
      const p = live.current;
      const [b, m] = p.playing ? p.levels() : [0, 0];
      bass += (b - bass) * 0.3;
      mid += (m - mid) * 0.3;
      if (!p.playing && bass < 0.004) {
        if (quiet) return;
        quiet = true; // un dernier passage remet tout à zéro
        bass = 0;
        mid = 0;
      } else quiet = false;
      // La liste des éléments qui reçoivent le son est relue deux fois par seconde, pas à chaque image.
      const now = performance.now();
      if (now - listed > 500 || quiet) {
        pulsing = document.querySelectorAll('[data-pulse]');
        listed = now;
      }
      pulsing.forEach((el) => {
        el.style.setProperty('--bass', bass.toFixed(3));
        el.style.setProperty('--mid', mid.toFixed(3));
      });
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      root.classList.remove('anime');
    };
  }, []);

  return null;
}

/**
 * Un chiffre qui défile jusqu'à sa valeur. Reçoit le texte déjà mis en forme (« 310.57€ », « 3 275 »)
 * et anime sa partie numérique en gardant les mêmes décimales et le même suffixe.
 */
export function Rolling({ text }) {
  const [shown, setShown] = useState(text);
  const from = useRef(0);
  useEffect(() => {
    const m = String(text).match(/^(\D*?)(-?[\d\s  .,]*\d)(.*)$/);
    if (!m || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(text);
    const raw = m[2].replace(/[\s  ]/g, '');
    const decimals = raw.includes('.') ? raw.split('.')[1].length : 0;
    const end = parseFloat(raw);
    const start = from.current;
    const format = (v) => m[1] + (decimals ? v.toFixed(decimals) : new Intl.NumberFormat('fr-FR').format(Math.round(v))) + m[3];
    const t0 = performance.now();
    let raf;
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / 900);
      const eased = 1 - (1 - k) ** 3;
      setShown(format(start + (end - start) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = end;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return shown;
}
