/**
 * Le concours artistes : la course aux revenus. Une page d'un écran, accessible seulement pendant le concours :
 * à gauche les règles et le temps qui reste, à droite le podium des trois premiers.
 */
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { artistAvatar } from '../lib/fingerprint.js';
import { euros } from '../lib/format.js';
import { usePage } from '../lib/page.js';
import { useAuth } from '../state/auth.jsx';
import { CONTEST_PAGE, useContests } from '../state/contests.jsx';

const day = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/** Temps restant, mis à jour chaque minute. */
export function useCountdown(iso) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  const left = new Date(iso) - Date.now();
  if (!(left > 0)) return 'Terminé';
  const m = Math.floor(left / 6e4);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d} j ${String(h).padStart(2, '0')} h` : `${h} h ${String(m % 60).padStart(2, '0')} min`;
}

/** La progression des revenus d'un artiste, en petite courbe sous son nom. */
function Spark({ points }) {
  if (!points || points.length < 2) return null;
  const max = Math.max(1, ...points.map((p) => p.revenue_cents));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * 100).toFixed(1)} ${(28 - (p.revenue_cents / max) * 26).toFixed(1)}`).join('');
  return (
    <svg className="marche-courbe" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} pathLength="1" />
    </svg>
  );
}

function Step({ row, rank, serie }) {
  if (!row) {
    return (
      <li className={`marche rang-${rank} libre`}>
        <div className="marche-qui">
          <span className="marche-avatar" />
          <b>Place libre</b>
          <small>Encore à prendre</small>
        </div>
        <div className="socle"><span>{rank}</span></div>
      </li>
    );
  }
  return (
    <li className={`marche rang-${rank}`}>
      <Link className="marche-qui" to={`/artist/${row.artist_id}`}>
        <img className="marche-avatar" src={artistAvatar({ user_id: row.artist_id, picture: row.picture })} alt="" width="112" height="112" />
        <b>{row.artist_name}</b>
        <small>{row.genre || 'Artiste'}</small>
      </Link>
      <span className="marche-eur">{euros(row.revenue_cents)}</span>
      <Spark points={serie?.points} />
      <div className="socle"><span>{rank}</span></div>
    </li>
  );
}

export default function Contest() {
  usePage('Concours artistes');
  const { user } = useAuth();
  const { artist, fan, ready } = useContests();
  const left = useCountdown(artist?.contest?.ends_at);
  if (!ready) return <main className="page wrap"><p className="vide">Chargement…</p></main>;
  // Hors concours, la page n'existe pas : on renvoie vers la tombola si elle tourne, sinon vers l'accueil.
  if (!artist) return <Navigate to={fan ? CONTEST_PAGE.fan : '/'} replace />;

  const { contest, leaderboard = [], series = [] } = artist;
  const top = [1, 2, 3].map((rank) => leaderboard.find((r) => r.rank === rank) || null);
  const serieOf = (row) => row && series.find((s) => s.artist_id === row.artist_id);
  const space = user?.role === 'artist' ? '/artist-dashboard?tab=stats' : user ? '/settings?tab=artist' : '/register?artiste=1';

  return (
    <main className="concours">
      <div className="concours-in wrap">
        <header className="concours-tete">
          <span className="mono direct"><i />Concours artistes · en cours</span>
          <h1>{contest.title || 'Course aux revenus'}</h1>
          <p>{contest.subtitle || 'Le classement suit ce que les artistes gagnent réellement sur leurs ventes payantes. Les ajouts gratuits ne comptent pas.'}</p>
          <dl className="faits">
            <div><dt>Fin dans</dt><dd>{left}</dd></div>
            <div><dt>Période</dt><dd>{day(contest.starts_at)} → {day(contest.ends_at)}</dd></div>
            {contest.prize_label && <div><dt>À gagner</dt><dd>{contest.prize_label}</dd></div>}
          </dl>
          <div className="ctas">
            <Link className="pill accent" to={space}>{user?.role === 'artist' ? 'Voir mes ventes' : 'Participer avec ma musique'}</Link>
            {fan && <Link className="pill fil" to={CONTEST_PAGE.fan}>Concours fans · {fan.contest.prize_label} →</Link>}
          </div>
        </header>

        <ol className="trio" aria-label="Les trois premiers">
          <Step row={top[1]} rank={2} serie={serieOf(top[1])} />
          <Step row={top[0]} rank={1} serie={serieOf(top[0])} />
          <Step row={top[2]} rank={3} serie={serieOf(top[2])} />
        </ol>
      </div>
    </main>
  );
}
