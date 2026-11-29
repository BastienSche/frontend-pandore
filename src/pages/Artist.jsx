/** Page publique d'un artiste : qui il est, ce qui tourne le plus, ses albums, tout son catalogue. */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { BuyButton, FollowButton, Heart } from '../components/Actions.jsx';
import { ShareArtist } from '../components/Share.jsx';
import { AlbumCard, TrackCard } from '../components/Cards.jsx';
import { Stat } from '../components/Charts.jsx';
import Cover from '../components/Cover.jsx';
import { OutIcon, PauseIcon, PlayIcon } from '../components/Icons.jsx';
import PlayButton from '../components/PlayButton.jsx';
import { Coverflow, Orb, Stage } from '../components/Stage.jsx';
import { publicArtist, useApi } from '../lib/api.js';
import { usePage } from '../lib/page.js';
import { clock, count, genreTags, longTime, priceLabel } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { Missing } from './NotFound.jsx';

const KIND = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', presave: 'Pre-save', spotify: 'Spotify', apple: 'Apple Music', soundcloud: 'SoundCloud', website: 'Site web' };
const SORTS = [['recent', 'Récents'], ['popular', 'Les plus écoutés'], ['price', 'Prix croissant']];
const safe = (url) => /^https?:\/\//i.test(String(url || ''));
const priceOf = (t) => (t.is_free_price ? Number(t.min_price) || 0 : Number(t.price) || 0);

export default function Artist() {
  const { artistId } = useParams();
  const player = usePlayer();
  const { user, ownedTrack } = useAuth();
  const [sort, setSort] = useState('recent');
  const { data: artist, error, loading } = useApi(`/artists/${artistId}`, null, publicArtist);
  usePage(artist?.artist_name, artist ? artist.bio || `Écoute ${artist.artist_name} sur Kloud.` : '');
  if (error) return <Missing what="Cet artiste" />;
  if (loading || !artist) return <main className="page wrap"><p className="vide">Chargement…</p></main>;

  const links = artist.links.filter((l) => safe(l?.url));
  const tracks = artist.tracks;
  const popular = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
  const lead = popular[0];
  const most = Math.max(1, lead?.play_count || 0);
  const plays = tracks.reduce((n, t) => n + (t.play_count || 0), 0);
  const likes = tracks.reduce((n, t) => n + (t.likes_count || 0), 0);
  const length = tracks.reduce((n, t) => n + (Number(t.duration) || 0), 0);
  const genres = artist.genres.length ? artist.genres : [...new Set(tracks.flatMap((t) => genreTags(t.genre)))].slice(0, 3);
  const here = player.playing && player.track?.artist_id === artist.user_id;
  const leadOn = player.playing && player.track?.track_id === lead?.track_id;
  const all = sort === 'popular' ? popular : sort === 'price' ? [...tracks].sort((a, b) => priceOf(a) - priceOf(b)) : tracks;
  const shelf = artist.albums.map((a) => ({ key: a.album_id, to: `/album/${a.album_id}`, item: a, title: a.title, sub: priceLabel(a) }));

  return (
    <main className="page wrap artiste-page">
      {user?.user_id === artist.user_id && (
        <p className="encart en-ligne">C’est ton profil, tel que les autres le voient. <Link className="lien-discret" to="/artist-dashboard?tab=profil">Le modifier</Link></p>
      )}
      <header className="profil grand">
        <Orb artist={artist} playing={here} />
        <div>
          <p className="mono">Artiste{genres.length ? ` · ${genres.join(' · ')}` : ''}</p>
          <h1>{artist.artist_name}</h1>
          {artist.bio && <p className="fiche-desc">{artist.bio}</p>}
          <div className="fiche-actions">
            {tracks.length > 0 && (
              <button type="button" className="pill plein" onClick={() => (here ? player.toggle() : player.toggle(popular[0], popular))}>
                {here ? <PauseIcon /> : <PlayIcon />}
                {here ? 'Mettre en pause' : 'Tout écouter'}
              </button>
            )}
            <FollowButton artistId={artist.user_id} />
            <Heart type="artist" id={artist.user_id} />
            <ShareArtist artist={artist} />
          </div>
          {links.length > 0 && (
            <div className="puces">
              {links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.label || KIND[l.kind] || 'Lien'} <OutIcon /></a>)}
            </div>
          )}
        </div>
      </header>

      <div className="stats serre">
        <Stat label="Abonnés" value={count(artist.followers_count)} />
        <Stat label="Titres" value={count(tracks.length)} note={length ? `${longTime(length)} de musique` : undefined} />
        <Stat label="Écoutes" value={count(plays)} />
        <Stat label="J’aime" value={count(likes)} />
      </div>

      {lead && (
        <section className="une" data-rv>
          <div className="une-visuel"><Stage item={lead} alt={`Pochette de ${lead.title}`} playing={leadOn} /></div>
          <div className="une-txt">
            <span className="mono">Le plus écouté</span>
            <h2><Link to={`/track/${lead.track_id}`}>{lead.title}</Link></h2>
            <p className="aide">{[genreTags(lead.genre)[0], lead.duration ? clock(lead.duration) : '', `${count(lead.play_count)} écoute${lead.play_count > 1 ? 's' : ''}`, `${count(lead.likes_count)} j’aime`].filter(Boolean).join(' · ')}</p>
            <div className="fiche-actions">
              <button type="button" className="pill plein" onClick={() => player.toggle(lead, popular)}>{leadOn ? <PauseIcon /> : <PlayIcon />}{leadOn ? 'Mettre en pause' : 'Écouter l’extrait'}</button>
              <BuyButton item={lead} />
              <Heart id={lead.track_id} />
            </div>
          </div>
        </section>
      )}

      {popular.length > 1 && (
        <section className="suite">
          <h2 className="mono">Populaires</h2>
          <ol className="palmares large">
            {popular.slice(0, 5).map((t, i) => (
              <li key={t.track_id} data-rv>
                <span className="rg">{i + 1}</span>
                <PlayButton track={t} queue={popular} className="jouer mini" />
                <Cover item={t} width="48" height="48" />
                <div className="piste-txt"><Link to={`/track/${t.track_id}`}>{t.title}</Link><span className="qui">{count(t.play_count)} écoute{t.play_count > 1 ? 's' : ''}{t.duration ? ` · ${clock(t.duration)}` : ''}</span></div>
                <span className={`prix ${ownedTrack(t.track_id) ? 'acquis' : ''}`}>{ownedTrack(t.track_id) ? 'À toi' : priceLabel(t)}</span>
                <i style={{ width: `${Math.max(2, ((t.play_count || 0) / most) * 100)}%` }} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {artist.albums.length > 0 && (
        <section className="suite">
          <h2 className="mono">Albums · {artist.albums.length}</h2>
          {shelf.length > 2 ? <Coverflow items={shelf} /> : <div className="grille">{artist.albums.map((a) => <AlbumCard key={a.album_id} album={a} />)}</div>}
        </section>
      )}

      <section className="suite">
        <div className="suite-tete">
          <h2 className="mono">Tous les titres · {tracks.length}</h2>
          {tracks.length > 2 && <div className="choix">{SORTS.map(([id, label]) => <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>)}</div>}
        </div>
        {tracks.length ? <div className="grille">{all.map((t) => <TrackCard key={t.track_id} track={t} queue={all} />)}</div> : <p className="vide">Aucun titre publié pour l’instant.</p>}
      </section>
    </main>
  );
}
