import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { clock } from '../lib/format.js';
import { BuyButton } from './Actions.jsx';
import Cover from './Cover.jsx';
import { ListIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, RepeatIcon, VolumeIcon } from './Icons.jsx';

const REPEAT = { off: 'Répétition désactivée', all: 'Répéter la file', one: 'Répéter ce titre' };

/** Lecteur persistant : extrait borné, ou titre entier quand il est à toi. */
export default function Dock() {
  const player = usePlayer();
  const bar = useRef(null);
  const time = useRef(null);
  const spectrum = useRef(null);
  const ref = useRef(player);
  ref.current = player;
  const [queue, setQueue] = useState(false);

  useEffect(() => {
    let raf;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = ref.current;
      if (!bar.current || !p.track) return;
      const { elapsed, total } = p.position();
      const active = p.playing || elapsed > 0;
      bar.current.style.width = `${total ? ((active ? elapsed : 0) / total) * 100 : 0}%`;
      if (spectrum.current) p.bands().forEach((v, i) => (spectrum.current.children[i].style.transform = `scaleY(${Math.max(0.12, Math.min(1, v * 1.35)).toFixed(3)})`));
      const label = p.mode === 'library' ? 'À toi' : 'Extrait';
      time.current.textContent = p.error || (p.loading ? 'Préparation…' : total ? `${label} · ${clock(active ? elapsed : 0)} / ${clock(total)}` : label);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const t = player.track;
  if (!t) return null;
  const seek = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    player.seek((e.clientX - r.left) / r.width);
  };
  return (
    <aside className="dock" aria-label="Lecteur">
      {queue && (
        <div className="file">
          <p className="mono">File d’attente · {player.queue.length} titre{player.queue.length > 1 ? 's' : ''}</p>
          <ol>
            {player.queue.map((q) => (
              <li key={q.track_id}>
                <button type="button" aria-current={q.track_id === t.track_id || undefined} onClick={() => player.toggle(q, player.queue)}>
                  <Cover item={q} width="32" height="32" />
                  <span><b>{q.title}</b>{q.artist_name}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="dock-in">
        {/* La barre d'avance occupe toute la largeur du lecteur : facile à viser, même sur téléphone. */}
        <button type="button" className="d-piste" onClick={seek} aria-label="Avancer dans le titre"><i ref={bar} /></button>
        <Link className="d-cover" to={`/track/${t.track_id}`} aria-label={t.title}>
          <Cover item={t} width="44" height="44" />
          <span className={`spectre ${player.playing ? 'on' : ''}`} ref={spectrum} aria-hidden="true"><i /><i /><i /><i /><i /></span>
        </Link>
        <div className="d-txt">
          <div className="d-nom">
            <b>{t.title}</b>
            <span>{t.artist_name}</span>
          </div>
          <span className="d-temps" ref={time}>Extrait</span>
        </div>
        <div className="d-ctrl">
          <button type="button" className="plus" onClick={player.previous} aria-label="Titre précédent"><PrevIcon /></button>
          <button type="button" className="gros" onClick={() => player.toggle()} aria-label={player.playing ? 'Mettre en pause' : 'Lire'}>
            {player.playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button type="button" onClick={player.next} aria-label="Titre suivant" disabled={player.queue.length < 2}><NextIcon /></button>
          <button type="button" className={`plus rep-${player.repeat}`} onClick={player.cycleRepeat} aria-label={REPEAT[player.repeat]} title={REPEAT[player.repeat]}>
            <RepeatIcon />{player.repeat === 'one' && <i>1</i>}
          </button>
          <button type="button" className="plus" onClick={() => setQueue(!queue)} aria-expanded={queue} aria-label="File d’attente"><ListIcon /></button>
          <label className="volume plus">
            <VolumeIcon />
            <input type="range" min="0" max="1" step="0.02" value={player.volume} onChange={(e) => player.setVolume(+e.target.value)} aria-label="Volume" />
          </label>
        </div>
        <BuyButton item={t} short />
      </div>
    </aside>
  );
}
