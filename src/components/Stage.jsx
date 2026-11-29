/** Les objets en relief des pages intérieures : pochette sur scène, avatar en orbite, carrousel. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { artistAvatar } from '../lib/fingerprint.js';
import Cover from './Cover.jsx';
import { NextIcon, PrevIcon } from './Icons.jsx';

/**
 * Une pochette en 3D : elle s'incline sous le curseur, et un vinyle sort et tourne pendant la lecture.
 */
export function Stage({ item, alt = '', playing = false }) {
  return (
    <div className={`scene3d ${playing ? 'joue' : ''}`} data-tilt data-pulse>
      <div className="disque"><div><i /></div></div>
      <Cover item={item} alt={alt} className="scene3d-img" />
    </div>
  );
}

/** Un avatar au centre de trois anneaux en orbite. */
export function Orb({ artist, playing = false }) {
  return (
    <div className={`orbe ${playing ? 'joue' : ''}`} data-tilt data-pulse>
      <i className="anneau a1" />
      <i className="anneau a2" />
      <i className="anneau a3" />
      <img src={artistAvatar(artist)} alt="" width="168" height="168" />
    </div>
  );
}

/**
 * Carrousel 3D. `items` : [{ key, to, item, title, sub }]. L'élément du milieu fait face,
 * les autres pivotent et reculent. Se parcourt au doigt, à la molette horizontale ou avec les flèches.
 */
export function Coverflow({ items }) {
  const track = useRef(null);
  const [mid, setMid] = useState(0);
  useEffect(() => {
    const el = track.current;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const center = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      let nearest = Infinity;
      [...el.children].forEach((child, i) => {
        const d = (child.offsetLeft + child.offsetWidth / 2 - center) / child.offsetWidth;
        const a = Math.max(-2.2, Math.min(2.2, d));
        const side = Math.max(-1, Math.min(1, a));
        child.style.transform = `perspective(1100px) translateX(${a * -26}%) rotateY(${side * -48}deg) translateZ(${-Math.min(1, Math.abs(a)) * 150}px)`;
        child.style.zIndex = String(50 - Math.round(Math.abs(d) * 10));
        child.style.opacity = String(Math.max(0.2, 1 - Math.abs(d) * 0.24));
        if (Math.abs(d) < nearest) {
          nearest = Math.abs(d);
          best = i;
        }
      });
      setMid(best);
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    paint();
    el.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [items.length]);
  const go = (dir) => track.current.children[Math.max(0, Math.min(items.length - 1, mid + dir))]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  const current = items[mid];
  return (
    <div className="flux" data-rv>
      <div className="flux-piste" ref={track}>
        {items.map((x) => (
          <Link key={x.key} to={x.to} className="flux-item" aria-label={x.title}>
            <Cover item={x.item} />
          </Link>
        ))}
      </div>
      <div className="flux-bas">
        <button type="button" className="rond" onClick={() => go(-1)} disabled={mid === 0} aria-label="Précédent"><PrevIcon /></button>
        <p aria-live="polite"><b>{current?.title}</b><span>{current?.sub}</span></p>
        <button type="button" className="rond" onClick={() => go(1)} disabled={mid === items.length - 1} aria-label="Suivant"><NextIcon /></button>
      </div>
    </div>
  );
}
