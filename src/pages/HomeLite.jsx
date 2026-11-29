import { Link } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { ArtistCard, TrackCard } from '../components/Cards.jsx';
import { PauseIcon, PlayIcon } from '../components/Icons.jsx';
import { Symbol } from '../components/Logo.jsx';
import { count } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import Feedback from '../components/Feedback.jsx';

const POINTS = [
  ['Possédé, pas loué.', 'Un paiement, une fois. Le titre reste dans ta bibliothèque. Pas d’abonnement, pas de date de fin.'],
  ['Le fichier original.', 'Lecture intégrale et téléchargement du fichier déposé par l’artiste, WAV compris.'],
  ['95 % pour l’artiste.', 'C’est l’artiste qui fixe le prix. Kloud prélève 5 % sur chaque vente.'],
];

/**
 * L'accueil sans 3D : servi sur téléphone, sans WebGL, ou quand le mouvement est réduit.
 * Rien ne tourne en continu : le logo ne bouge qu'avec le son (data-pulse), les rangées défilent au doigt.
 */
export default function HomeLite({ stats, tracks, artists, contest, error }) {
  const player = usePlayer();
  const { user } = useAuth();
  const current = player.track || tracks[0];
  const space = user?.role === 'artist' ? '/artist-dashboard' : user ? '/settings?tab=artist' : '/register?artiste=1';

  return (
    <main className="lite">
      <section className="lite-hero">
        <div className={`lite-signe ${player.playing ? 'joue' : ''}`} data-pulse aria-hidden="true">
          <Symbol />
        </div>
        <p className="mono">Marketplace musicale · sans abonnement</p>
        <h1>
          <span className="sr-only">Kloud. </span>Achète-la. <em>Garde-la.</em>
        </h1>
        <p className="lite-intro">Écoute un extrait, achète le titre, il est à toi.</p>
        <div className="ctas">
          <Link className="pill plein" to="/browse">
            Découvrir le catalogue
          </Link>
          {current && (
            <button className="pill fil" type="button" onClick={() => player.toggle(current, tracks)}>
              {player.playing ? <PauseIcon /> : <PlayIcon />}
              <span>{player.playing ? 'Mettre en pause' : 'Écouter un extrait'}</span>
            </button>
          )}
        </div>
        {stats && (
          <p className="chiffres">
            <span><b>{count(stats.tracks_count)}</b> titres</span>
            <span><b>{count(stats.artists_count)}</b> artistes</span>
            <span><b>{count(stats.users_count)}</b> membres</span>
          </p>
        )}
        {contest && (
          <Link className="mono lien" to={contest.to}>
            {contest.label} →
          </Link>
        )}
      </section>

      <section className="lite-bloc">
        <header>
          <h2 className="mono">Derniers titres</h2>
          <Link className="mono lien" to="/browse">Tout voir →</Link>
        </header>
        {error ? (
          <p className="vide">Le catalogue ne répond pas pour l’instant.</p>
        ) : (
          <div className="rangee">
            {tracks.length ? tracks.map((t) => <TrackCard key={t.track_id} track={t} queue={tracks} />) : <p className="vide">Chargement…</p>}
          </div>
        )}
      </section>

      <section className="lite-bloc lite-points" aria-label="Le principe">
        <ol>
          {POINTS.map(([title, text]) => (
            <li key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {artists.length > 0 && (
        <section className="lite-bloc">
          <header>
            <h2 className="mono">Ceux qui publient ici</h2>
            <Link className="mono lien" to="/browse?tab=artistes">Tous →</Link>
          </header>
          <div className="rangee artistes-rangee">
            {artists.map((a) => <ArtistCard key={a.user_id} artist={a} />)}
          </div>
        </section>
      )}

      <section className="lite-bloc lite-avis">
        <h2 className="mono">Ton avis compte</h2>
        <p className="aide">Kloud se construit avec ceux qui l’utilisent. Une idée, un bug, un mot : on lit tout.</p>
        <Feedback compact />
      </section>

      <section className="lite-bloc lite-artiste">
        <span className="mono">Pour les artistes</span>
        <h2>
          Ta musique, <em>ton prix.</em>
        </h2>
        <p>95 % de chaque vente · retrait dès 10 € · paiements par Stripe</p>
        <div className="ctas">
          <Link className="pill accent" to={space}>
            Ouvrir mon espace artiste
          </Link>
          <Link className="pill fil" to="/browse">
            Tout le catalogue
          </Link>
        </div>
      </section>
    </main>
  );
}
