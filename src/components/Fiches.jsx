/**
 * Les fiches d'un titre, d'un album ou d'un artiste, pour le volet du ciel de Découvrir : l'essentiel
 * (écouter, acheter, aimer, quelques chiffres) sans quitter le ciel. Le reste est sur la page.
 * Elles s'affichent tout de suite avec ce que le catalogue connaît déjà, puis se complètent.
 */
import { Link } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { asList, publicArtist, useApi } from '../lib/api.js';
import { AVAILABILITY, MIX, clock, count, genreTags, longTime, previewWindow, priceLabel } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { BuyButton, DownloadButton, FollowButton, Heart } from './Actions.jsx';
import { TrackRow } from './Cards.jsx';
import { Extract } from './Charts.jsx';
import { PauseIcon, PlayIcon } from './Icons.jsx';

const plural = (n, word) => `${count(n)} ${word}${n > 1 ? 's' : ''}`;

export const day = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

/** Les crédits d'un titre, dans l'ordre de la fiche. Partagé avec la page du titre. */
export function trackCredits(track) {
  return [
    ['Producteur', track.producer],
    ['Beatmaker', track.beatmaker],
    ['Version', MIX[track.mix_version] || track.mix_version],
    ['Disponibilité', AVAILABILITY[track.availability]],
    ['Sortie', track.release_date ? day(track.release_date) : ''],
    ['Durée', track.duration ? clock(track.duration) : ''],
    ['BPM', track.bpm],
    ['Tonalité', track.key],
    ['ISRC', track.isrc],
  ].filter(([, v]) => v);
}

/** Une ligne de petits faits : « 21 écoutes · 2 j’aime · 104 BPM ». */
const Facts = ({ items }) => <p className="volet-faits">{items.filter(Boolean).join(' · ')}</p>;

/* ---------- titre ---------- */
export function TrackFiche({ item, queue }) {
  const player = usePlayer();
  const { ownedTrack } = useAuth();
  const full = useApi(`/tracks/${item.track_id}`);
  const track = { ...item, ...(full.data || {}) };
  const albumQ = useApi(track.album_id ? `/albums/${track.album_id}` : null);
  const mine = Boolean(track.file_url || ownedTrack(track.track_id));
  const on = player.playing && player.track?.track_id === track.track_id;
  const win = previewWindow(track);
  const credits = [track.producer && `Prod. ${track.producer}`, track.beatmaker && `Beat ${track.beatmaker}`].filter(Boolean).join(' · ');

  return (
    <>
      <p className="mono">{[...genreTags(track.genre), track.duration ? clock(track.duration) : ''].filter(Boolean).join(' · ') || 'Titre'}</p>
      <h2>{track.title}</h2>
      <p className="ciel-qui">
        par <Link to={`/artist/${track.artist_id}`}>{track.artist_name}</Link>
        {track.album_id && albumQ.data && <> · <Link to={`/album/${track.album_id}`}>{albumQ.data.title}</Link></>}
      </p>
      <div className="volet-actions">
        <button type="button" className="jouer volet-jouer" aria-pressed={on} aria-label={on ? 'Mettre en pause' : mine ? 'Lire le titre' : `Écouter ${win.length} secondes`} onClick={() => player.toggle(track, queue?.length ? queue : [track])}>
          {on ? <PauseIcon /> : <PlayIcon />}
        </button>
        <BuyButton item={track} />
        {track.file_url && <DownloadButton track={track} className="rond" label="" />}
        <Heart id={track.track_id} />
      </div>
      {!mine && <Extract start={win.start} length={win.length} total={Number(track.duration) || 0} />}
      <Facts items={[`${count(track.play_count)} écoute${track.play_count > 1 ? 's' : ''}`, `${count(track.likes_count)} j’aime`, track.bpm && `${track.bpm} BPM`, MIX[track.mix_version], track.availability === 'exclusive' && 'Exclu Kloud']} />
      {credits && <p className="volet-credits">{credits}</p>}
      {track.description && <p className="volet-desc">{track.description}</p>}
      {!mine && <p className="volet-note">95 % du prix va à l’artiste. Tu paies une fois, le titre est à toi.</p>}
    </>
  );
}

/* ---------- album ---------- */
export function AlbumFiche({ item }) {
  const player = usePlayer();
  const { ownsAlbum } = useAuth();
  const full = useApi(`/albums/${item.album_id}`);
  const album = { ...item, ...(full.data || {}) };
  const ids = (album.track_ids || []).filter(Boolean);
  const tracksQ = useApi(ids.length ? '/tracks' : null, { ids: ids.join(',') }, (d) => asList(d, 'tracks'));
  const tracks = tracksQ.data || [];
  const mine = ownsAlbum(album.album_id);
  const here = player.playing && tracks.some((t) => t.track_id === player.track?.track_id);
  const length = tracks.reduce((n, t) => n + (Number(t.duration) || 0), 0);

  return (
    <>
      <p className="mono">{['Album', ids.length ? plural(ids.length, 'titre') : '', length ? longTime(length) : ''].filter(Boolean).join(' · ')}</p>
      <h2>{album.title}</h2>
      <p className="ciel-qui">par <Link to={`/artist/${album.artist_id}`}>{album.artist_name}</Link></p>
      <div className="volet-actions">
        {tracks.length > 0 && (
          <button type="button" className="jouer volet-jouer" aria-pressed={here} aria-label={here ? 'Mettre en pause' : mine ? 'Lire l’album' : 'Écouter les extraits'} onClick={() => (here ? player.toggle() : player.toggle(tracks[0], tracks))}>
            {here ? <PauseIcon /> : <PlayIcon />}
          </button>
        )}
        <BuyButton item={album} type="album" />
        <Heart type="album" id={album.album_id} />
      </div>
      <ol className="pistes">
        {tracksQ.loading && <li className="vide">Chargement des titres…</li>}
        {tracks.map((t, i) => (
          <TrackRow key={t.track_id} track={t} queue={tracks} index={i}>
            {t.file_url ? <DownloadButton track={t} className="rond" label="" /> : <span className="prix">{priceLabel(t)}</span>}
          </TrackRow>
        ))}
      </ol>
    </>
  );
}

/* ---------- artiste ---------- */
export function ArtistFiche({ item }) {
  const player = usePlayer();
  const full = useApi(`/artists/${item.user_id}`, null, publicArtist);
  const artist = full.data ? { ...item, ...full.data } : { tracks: [], genres: [], ...item };
  const tracks = artist.tracks || [];
  const popular = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
  const plays = tracks.reduce((n, t) => n + (t.play_count || 0), 0);
  const genres = artist.genres?.length ? artist.genres : [...new Set(tracks.flatMap((t) => genreTags(t.genre)))].slice(0, 3);
  const here = player.playing && player.track?.artist_id === artist.user_id;

  return (
    <>
      <p className="mono">Artiste{genres.length ? ` · ${genres.join(' · ')}` : ''}</p>
      <h2>{artist.artist_name}</h2>
      <div className="volet-actions">
        {tracks.length > 0 && (
          <button type="button" className="jouer volet-jouer" aria-pressed={here} aria-label={here ? 'Mettre en pause' : 'Tout écouter'} onClick={() => (here ? player.toggle() : player.toggle(popular[0], popular))}>
            {here ? <PauseIcon /> : <PlayIcon />}
          </button>
        )}
        <FollowButton artistId={artist.user_id} />
      </div>
      <Facts items={[plural(artist.followers_count || 0, 'abonné'), plural(tracks.length, 'titre'), `${count(plays)} écoute${plays > 1 ? 's' : ''}`]} />
      {artist.bio && <p className="volet-desc">{artist.bio}</p>}
      {popular.length > 0 && (
        <ol className="pistes">
          {popular.slice(0, 5).map((t, i) => (
            <TrackRow key={t.track_id} track={t} queue={popular} index={i}>
              <span className="prix">{priceLabel(t)}</span>
            </TrackRow>
          ))}
        </ol>
      )}
    </>
  );
}
