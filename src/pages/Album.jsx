import { Link, useParams } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { BuyButton, DownloadButton, Heart, ShareButton } from '../components/Actions.jsx';
import { AlbumCard, TrackRow } from '../components/Cards.jsx';
import { Stage } from '../components/Stage.jsx';
import { PauseIcon, PlayIcon } from '../components/Icons.jsx';
import { asList, publicArtist, useApi } from '../lib/api.js';
import { AVAILABILITY, MIX, count, euros, longTime, priceLabel, priceMode } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { shuffled, usePage } from '../lib/page.js';
import { Missing } from './NotFound.jsx';

const priceOf = (t) => (t.is_free_price ? Number(t.min_price) || 0 : Number(t.price) || 0);

export default function Album() {
  const { albumId } = useParams();
  const player = usePlayer();
  const { ownsAlbum } = useAuth();
  const { data: album, error, loading } = useApi(`/albums/${albumId}`);
  const ids = (album?.track_ids || []).filter(Boolean);
  const tracksQ = useApi(ids.length ? '/tracks' : null, { ids: ids.join(',') }, (d) => asList(d, 'tracks'));
  const artistQ = useApi(album ? `/artists/${album.artist_id}` : null, null, publicArtist);
  usePage(album ? `${album.title} · ${album.artist_name}` : '', album ? album.description || `Écoute l’album ${album.title} de ${album.artist_name} sur Kloud.` : '');
  if (error) return <Missing what="Cet album" />;
  if (loading || !album) return <main className="page wrap"><p className="vide">Chargement…</p></main>;
  const tracks = tracksQ.data || [];
  const mine = ownsAlbum(album.album_id);
  const here = player.playing && tracks.some((t) => t.track_id === player.track?.track_id);
  const length = tracks.reduce((n, t) => n + (Number(t.duration) || 0), 0);
  const plays = tracks.reduce((n, t) => n + (t.play_count || 0), 0);
  const unit = tracks.reduce((n, t) => n + priceOf(t), 0);
  const whole = priceMode(album) === 'fixe' ? Number(album.price) : 0;
  const saved = whole > 0 && unit > whole ? unit - whole : 0;
  const credits = [['Producteur', album.producer], ['Beatmaker', album.beatmaker], ['Version', MIX[album.mix_version] || album.mix_version], ['Disponibilité', AVAILABILITY[album.availability]]].filter(([, v]) => v);
  const more = (artistQ.data?.albums || []).filter((a) => a.album_id !== album.album_id).slice(0, 6);

  return (
    <main className="page wrap">
      <div className="fiche">
        <div className="fiche-visuel libre"><Stage item={album} alt={`Pochette de ${album.title}`} playing={here} /></div>
        <div className="fiche-txt">
          <p className="mono">{[mine ? 'À toi' : 'Album', `${ids.length} titre${ids.length > 1 ? 's' : ''}`, length ? longTime(length) : '', album.status === 'draft' ? 'Brouillon' : ''].filter(Boolean).join(' · ')}</p>
          <h1>{album.title}</h1>
          <p className="fiche-qui"><Link to={`/artist/${album.artist_id}`}>{album.artist_name}</Link></p>
          {album.availability === 'exclusive' && <p className="badges"><span>Exclusivité Kloud</span></p>}
          <div className="fiche-actions">
            {tracks.length > 0 && <button type="button" className="pill plein" onClick={() => (here ? player.toggle() : player.toggle(tracks[0], tracks))}>{here ? <PauseIcon /> : <PlayIcon />} {here ? 'Mettre en pause' : mine ? 'Lire l’album' : 'Écouter les extraits'}</button>}
            {tracks.length > 2 && <button type="button" className="pill fil" onClick={() => { const mix = shuffled(tracks); player.toggle(mix[0], mix); }}>Aléatoire</button>}
            <BuyButton item={album} type="album" />
          </div>
          <div className="fiche-actions secondaires">
            <Heart type="album" id={album.album_id} />
            <ShareButton path={`/album/${album.album_id}`} title={`${album.title} · ${album.artist_name}`} />
          </div>
          <dl className="chiffres">
            <div><dt>Titres</dt><dd>{ids.length}</dd></div>
            {length > 0 && <div><dt>Durée</dt><dd>{longTime(length)}</dd></div>}
            <div><dt>Écoutes</dt><dd>{count(plays)}</dd></div>
            <div><dt>J’aime</dt><dd>{count(album.likes_count)}</dd></div>
          </dl>
          {!mine && saved > 0 && <p className="encart en-ligne">L’album entier coûte {euros(whole)} : {euros(saved)} de moins que ses {tracks.length} titres achetés un par un.</p>}
          {album.description && <p className="fiche-desc">{album.description}</p>}
          <ol className="pistes">
            {tracksQ.loading && <li className="vide">Chargement des titres…</li>}
            {tracks.map((t, i) => (
              <TrackRow key={t.track_id} track={t} queue={tracks} index={i}>
                {t.file_url ? <DownloadButton track={t} className="rond" label="" /> : <span className="prix">{priceLabel(t)}</span>}
              </TrackRow>
            ))}
          </ol>
          {credits.length > 0 && <dl className="credits">{credits.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        </div>
      </div>
      {more.length > 0 && (
        <section className="suite">
          <h2 className="mono">Du même artiste</h2>
          <div className="grille">{more.map((a) => <AlbumCard key={a.album_id} album={a} />)}</div>
        </section>
      )}
    </main>
  );
}
