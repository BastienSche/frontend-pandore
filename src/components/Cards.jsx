import { Link } from 'react-router-dom';
import { artistAvatar } from '../lib/fingerprint.js';
import { albumTrackCount, clock, genreTags, priceShort } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { Heart } from './Actions.jsx';
import Cover from './Cover.jsx';
import PlayButton from './PlayButton.jsx';

export function TrackCard({ track, queue }) {
  const { ownedTrack } = useAuth();
  const mine = Boolean(ownedTrack(track.track_id));
  return (
    <article className="titre" data-rv>
      <Link className="pochette" to={`/track/${track.track_id}`} aria-label={track.title} data-tilt data-pulse>
        <Cover item={track} width="214" height="214" />
        <Heart id={track.track_id} className="rond sur-pochette" />
        <PlayButton track={track} queue={queue} />
      </Link>
      <div>
        <h3><Link to={`/track/${track.track_id}`}>{track.title}</Link></h3>
        <p className="qui"><Link to={`/artist/${track.artist_id}`}>{track.artist_name}</Link></p>
      </div>
      <div className="bas">
        <span>{genreTags(track.genre)[0] || 'Titre'}</span>
        <span className={`prix ${mine ? 'acquis' : ''}`}>{mine ? 'À toi' : priceShort(track)}</span>
      </div>
    </article>
  );
}

export function AlbumCard({ album, to }) {
  const { ownsAlbum } = useAuth();
  const n = albumTrackCount(album);
  const mine = ownsAlbum(album.album_id);
  const href = to || `/album/${album.album_id}`;
  return (
    <article className="titre" data-rv>
      <Link className="pochette" to={href} aria-label={album.title} data-tilt>
        <Cover item={album} width="214" height="214" />
      </Link>
      <div>
        <h3><Link to={href}>{album.title}</Link></h3>
        <p className="qui"><Link to={`/artist/${album.artist_id}`}>{album.artist_name}</Link></p>
      </div>
      <div className="bas">
        <span>{n ? `${n} titre${n > 1 ? 's' : ''}` : 'Album'}</span>
        <span className={`prix ${mine ? 'acquis' : ''}`}>{mine ? 'À toi' : priceShort(album)}</span>
      </div>
    </article>
  );
}

export function ArtistCard({ artist }) {
  return (
    <Link className="artiste" to={`/artist/${artist.user_id}`} data-rv>
      <img src={artistAvatar(artist)} alt="" loading="lazy" width="120" height="120" />
      <b>{artist.artist_name}</b>
      <span className="mono">{artist.followers_count ? `${artist.followers_count} abonné${artist.followers_count > 1 ? 's' : ''}` : 'Artiste'}</span>
    </Link>
  );
}

/** Une ligne de titre, pour les listes (album, bibliothèque, playlist). `children` reçoit les actions de fin de ligne. */
export function TrackRow({ track, queue, index, children }) {
  return (
    <li className="piste" data-rv>
      {index != null && <span className="rg">{String(index + 1).padStart(2, '0')}</span>}
      <PlayButton track={track} queue={queue} className="jouer mini" />
      <Cover item={track} width="40" height="40" />
      <div className="piste-txt">
        <Link to={`/track/${track.track_id}`}>{track.title}</Link>
        <Link className="qui" to={`/artist/${track.artist_id}`}>{track.artist_name}</Link>
      </div>
      <span className="mono piste-duree">{track.duration ? clock(track.duration) : ''}</span>
      <div className="piste-actions">{children}</div>
    </li>
  );
}
