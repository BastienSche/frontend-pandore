import { Link, useParams } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { AddToPlaylist, BuyButton, DownloadButton, FollowButton, Heart, ShareButton } from '../components/Actions.jsx';
import { TrackCard } from '../components/Cards.jsx';
import { Extract, Segments } from '../components/Charts.jsx';
import { trackCredits } from '../components/Fiches.jsx';
import { Stage } from '../components/Stage.jsx';
import { PauseIcon, PlayIcon } from '../components/Icons.jsx';
import { publicArtist, useApi } from '../lib/api.js';
import { artistAvatar } from '../lib/fingerprint.js';
import { clock, count, euros, genreTags, previewWindow, priceMode } from '../lib/format.js';
import { usePage } from '../lib/page.js';
import { Missing } from './NotFound.jsx';

/** Fiche d'un titre. Si le titre est à toi, la même page donne la lecture intégrale et le téléchargement. */
export default function Track() {
  const { trackId } = useParams();
  const player = usePlayer();
  const { data: track, error, loading } = useApi(`/tracks/${trackId}`);
  const artistQ = useApi(track ? `/artists/${track.artist_id}` : null, null, publicArtist);
  const albumQ = useApi(track?.album_id ? `/albums/${track.album_id}` : null);
  usePage(track ? `${track.title} · ${track.artist_name}` : '', track ? track.description || `Écoute ${track.title} de ${track.artist_name} sur Kloud.` : '');
  if (error) return <Missing what="Ce titre" />;
  if (loading || !track) return <main className="page wrap"><p className="vide">Chargement…</p></main>;

  const mine = Boolean(track.file_url); // le serveur ne donne le fichier complet qu'au propriétaire
  const active = player.playing && player.track?.track_id === track.track_id;
  const artist = artistQ.data;
  const others = (artist?.tracks || []).filter((t) => t.track_id !== track.track_id).slice(0, 6);
  const queue = [track, ...others];
  const win = previewWindow(track);
  const mode = priceMode(track);
  const amount = mode === 'fixe' ? Number(track.price) : mode === 'libre-min' ? Number(track.min_price) : 0;
  const splits = (track.splits || []).filter((s) => s?.party && Number(s.percent) > 0);
  const credits = trackCredits(track);
  const mastering = track.mastering && (track.mastering.engineer || track.mastering.studio || track.mastering.details) ? track.mastering : null;

  return (
    <main className="page wrap">
      <div className="fiche">
        <div className="fiche-visuel libre"><Stage item={track} alt={`Pochette de ${track.title}`} playing={active} /></div>
        <div className="fiche-txt">
          <p className="mono">{[mine ? 'À toi' : 'Titre', ...genreTags(track.genre), track.status === 'draft' ? 'Brouillon' : ''].filter(Boolean).join(' · ')}</p>
          <h1>{track.title}</h1>
          <p className="fiche-qui">
            <Link to={`/artist/${track.artist_id}`}>{track.artist_name}</Link>
            {track.album_id && <> · <Link to={`/album/${track.album_id}`}>{albumQ.data?.title || 'voir l’album'}</Link></>}
          </p>
          {(track.availability === 'exclusive' || track.mix_version === 'maquette') && (
            <p className="badges">{track.availability === 'exclusive' && <span>Exclusivité Kloud</span>}{track.mix_version === 'maquette' && <span>Maquette</span>}</p>
          )}
          <div className="fiche-actions">
            <button type="button" className="pill plein" onClick={() => player.toggle(track, queue)}>
              {active ? <PauseIcon /> : <PlayIcon />}
              {active ? 'Mettre en pause' : mine ? 'Lire le titre' : `Écouter ${win.length} secondes`}
            </button>
            {/* Toujours là : « Acheter… », « Dans ta bibliothèque ✓ » ou « C'est ton titre » selon le cas. */}
            <BuyButton item={track} />
            {mine && <DownloadButton track={track} />}
          </div>
          <div className="fiche-actions secondaires">
            <Heart id={track.track_id} />
            <AddToPlaylist track={track} />
            <ShareButton path={`/track/${track.track_id}`} title={`${track.title} · ${track.artist_name}`} />
          </div>
          <dl className="chiffres">
            <div><dt>Écoutes</dt><dd>{count(track.play_count)}</dd></div>
            <div><dt>J’aime</dt><dd>{count(track.likes_count)}</dd></div>
            {track.duration > 0 && <div><dt>Durée</dt><dd>{clock(track.duration)}</dd></div>}
            {track.bpm && <div><dt>BPM</dt><dd>{track.bpm}</dd></div>}
          </dl>
          {!mine && <Extract start={win.start} length={win.length} total={Number(track.duration) || 0} />}
          {track.description && <p className="fiche-desc">{track.description}</p>}
        </div>
      </div>

      <div className="fiche-blocs">
        {!mine && (
          <section className="bloc" data-rv>
            <h2>Où va ton argent</h2>
            {amount > 0 ? (
              <Segments parts={[{ label: `Pour ${track.artist_name}`, value: amount - Math.round(amount * 0.05) }, { label: 'Commission Kloud', value: Math.round(amount * 0.05), rest: true }]} format={euros} />
            ) : (
              <p className="aide">{mode === 'gratuit' ? 'Ce titre est gratuit : il s’ajoute à ta bibliothèque sans paiement.' : 'Prix libre : tu donnes ce que tu veux, même rien.'}</p>
            )}
            <p className="aide">{amount > 0 ? (mode === 'libre-min' ? 'Calculé sur le prix minimum. ' : '') : ''}Sur chaque paiement, 95 % reviennent à l’artiste. Tu paies une fois, le fichier est à toi.</p>
          </section>
        )}
        {splits.length > 0 && (
          <section className="bloc" data-rv>
            <h2>Répartition des revenus</h2>
            <Segments parts={splits.slice(0, 5).map((s) => ({ label: s.party, sub: s.role, value: Number(s.percent) }))} format={(v) => `${v} %`} total={100} share={false} />
          </section>
        )}
        {credits.length > 0 && (
          <section className="bloc" data-rv>
            <h2>Crédits</h2>
            <dl className="credits">{credits.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </section>
        )}
        {mastering && (
          <section className="bloc" data-rv>
            <h2>Mastering</h2>
            <dl className="credits">
              {mastering.engineer && <div><dt>Ingénieur</dt><dd>{mastering.engineer}</dd></div>}
              {mastering.studio && <div><dt>Studio</dt><dd>{mastering.studio}</dd></div>}
            </dl>
            {mastering.details && <p className="aide">{mastering.details}</p>}
          </section>
        )}
        {artist && (
          <section className="bloc artiste-carte" data-rv>
            <h2>L’artiste</h2>
            <Link className="artiste-ligne" to={`/artist/${artist.user_id}`}>
              <img src={artistAvatar(artist)} alt="" width="64" height="64" />
              <span><b>{artist.artist_name}</b><small>{count(artist.followers_count)} abonné{artist.followers_count > 1 ? 's' : ''} · {artist.tracks.length} titre{artist.tracks.length > 1 ? 's' : ''}</small></span>
            </Link>
            {artist.bio && <p className="aide coupe">{artist.bio}</p>}
            <div className="ligne"><FollowButton artistId={artist.user_id} /><Link className="pill fil" to={`/artist/${artist.user_id}`}>Voir sa page</Link></div>
          </section>
        )}
      </div>

      {others.length > 0 && (
        <section className="suite">
          <h2 className="mono">Du même artiste</h2>
          <div className="grille">{others.map((t) => <TrackCard key={t.track_id} track={t} queue={queue} />)}</div>
        </section>
      )}
    </main>
  );
}
