import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DownloadButton, Heart } from '../components/Actions.jsx';
import { AlbumCard, ArtistCard, TrackRow } from '../components/Cards.jsx';
import { Stat, Tabs } from '../components/Charts.jsx';
import { Coverflow } from '../components/Stage.jsx';
import { api, reload, publicArtist, useApi } from '../lib/api.js';
import { count, longTime } from '../lib/format.js';
import { shuffled, usePage } from '../lib/page.js';
import { usePlayer } from '../audio/Player.jsx';
import { PlayIcon } from '../components/Icons.jsx';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';

const TABS = [['titres', 'Titres'], ['albums', 'Albums'], ['aimes', 'J’aime'], ['abonnements', 'Abonnements']];
const SORTS = [['recent', 'Derniers achats'], ['az', 'A → Z'], ['artist', 'Par artiste']];

export default function Library() {
  const { library } = useAuth();
  const player = usePlayer();
  usePage('Bibliothèque');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'titres';
  const likesQ = useApi(tab === 'aimes' ? '/likes' : null);
  const followsQ = useApi(tab === 'abonnements' ? '/follows' : null, null, (d) => d.map(publicArtist));

  // Retour du paiement : on vérifie la session une seule fois, puis on retire le paramètre de l'URL.
  const checked = useRef(false);
  useEffect(() => {
    const session = params.get('session_id');
    if (!session || checked.current) return;
    checked.current = true;
    // Stripe peut valider quelques secondes après le retour (paiement différé) : on revérifie avant de conclure.
    const verify = async (left) => {
      const st = await api.get(`/purchases/status/${session}`);
      if (st.status === 'paid') return 'paid';
      if (left > 0 && !['expired', 'canceled', 'cancelled'].includes(st.status)) {
        await new Promise((r) => setTimeout(r, 2500));
        return verify(left - 1);
      }
      return st.status === 'complete' ? 'pending' : 'failed';
    };
    verify(4)
      .then((r) => {
        if (r === 'paid') {
          toast.ok('Achat confirmé : c’est à toi.');
          reload(); // la bibliothèque se relit avec le nouvel achat
        } else if (r === 'pending') toast.say('Paiement reçu, en cours de validation : ton achat apparaîtra ici dans quelques minutes.');
        else toast.say('Le paiement n’a pas abouti.');
      })
      .catch(() => toast.fail('Impossible de vérifier ce paiement'))
      .finally(() => setParams(tab === 'titres' ? {} : { tab }, { replace: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [q, setQ] = useState('');
  const [sort, setSort] = useState('recent');
  const liked = likesQ.data?.tracks || [];
  const likedAlbums = likesQ.data?.albums || [];
  const likedArtists = (likesQ.data?.artists || []).map(publicArtist);
  const playable = library.tracks.filter((t) => t.file_url || t.preview_url);
  const mix = () => {
    const list = shuffled(playable);
    player.toggle(list[0], list);
  };
  const needle = q.trim().toLowerCase();
  let mine = library.tracks.filter((t) => !needle || `${t.title} ${t.artist_name}`.toLowerCase().includes(needle));
  if (sort === 'az') mine = [...mine].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  if (sort === 'artist') mine = [...mine].sort((a, b) => a.artist_name.localeCompare(b.artist_name, 'fr') || a.title.localeCompare(b.title, 'fr'));
  const artists = new Set([...library.tracks, ...library.albums].map((x) => x.artist_id)).size;
  const length = library.tracks.reduce((n, t) => n + (Number(t.duration) || 0), 0);
  // La collection en relief : les albums d'abord, puis les titres achetés à l'unité.
  const shelf = [
    ...library.albums.map((a) => ({ key: a.album_id, to: `/library/albums/${a.album_id}`, item: a, title: a.title, sub: `${a.artist_name} · album` })),
    ...library.tracks.filter((t) => !t.via_album).map((t) => ({ key: t.track_id, to: `/library/tracks/${t.track_id}`, item: t, title: t.title, sub: t.artist_name })),
  ].slice(0, 18);
  return (
    <main className="page wrap">
      <header className="page-tete">
        <span className="mono">Ce qui est à toi</span>
        <h1>Bibliothèque</h1>
      </header>
      {shelf.length > 2 && <Coverflow items={shelf} />}
      {library.tracks.length > 0 && (
        <div className="stats serre">
          <Stat label="Titres à toi" value={count(library.tracks.length)} note={length ? `${longTime(length)} de musique` : undefined} />
          <Stat label="Albums" value={count(library.albums.length)} />
          <Stat label="Artistes soutenus" value={count(artists)} note="95 % de chaque achat leur revient" />
        </div>
      )}
      <div className="filtres">
        <Tabs tabs={TABS} value={tab} onChange={(id) => setParams(id === 'titres' ? {} : { tab: id }, { replace: true })} />
        {tab === 'titres' && library.tracks.length > 5 && (
          <div className="ligne">
            <input className="saisie compacte" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Un titre, un artiste" aria-label="Chercher dans ta bibliothèque" />
            <label className="tri-liste"><span className="mono">Trier</span><select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          </div>
        )}
      </div>

      {tab === 'titres' && (library.tracks.length ? (
        <>
        {playable.length > 1 && (
          <div className="ligne lecture">
            <button type="button" className="pill plein" onClick={() => player.toggle(mine[0] || playable[0], mine.length ? mine : playable)}><PlayIcon /> Tout lire</button>
            <button type="button" className="pill fil" onClick={mix}>Lecture aléatoire</button>
          </div>
        )}
        <ol className="pistes">
          {mine.length === 0 && <li className="vide">Rien ne correspond à « {q} ».</li>}
          {mine.map((t) => (
            <TrackRow key={t.track_id} track={t} queue={mine}>
              <Heart id={t.track_id} />
              <DownloadButton track={t} className="rond" label="" />
              <Link className="pill fil petit" to={`/library/tracks/${t.track_id}`}>Ouvrir</Link>
            </TrackRow>
          ))}
        </ol>
        </>
      ) : <Empty text="Tu n’as encore rien acheté. Un extrait suffit pour savoir." />)}

      {tab === 'albums' && (library.albums.length ? (
        <div className="grille">{library.albums.map((a) => <AlbumCard key={a.album_id} album={a} to={`/library/albums/${a.album_id}`} />)}</div>
      ) : <Empty text="Aucun album dans ta bibliothèque pour l’instant." />)}

      {tab === 'aimes' && (liked.length + likedAlbums.length + likedArtists.length ? (
        <>
          {liked.length > 0 && <ol className="pistes">{liked.map((t) => <TrackRow key={t.track_id} track={t} queue={liked}><Heart id={t.track_id} /></TrackRow>)}</ol>}
          {likedAlbums.length > 0 && <section className="suite"><h2 className="mono">Albums aimés · {likedAlbums.length}</h2><div className="grille">{likedAlbums.map((a) => <AlbumCard key={a.album_id} album={a} />)}</div></section>}
          {likedArtists.length > 0 && <section className="suite"><h2 className="mono">Artistes aimés · {likedArtists.length}</h2><div className="artistes">{likedArtists.map((a) => <ArtistCard key={a.user_id} artist={a} />)}</div></section>}
        </>
      ) : <Empty text={likesQ.loading ? 'Chargement…' : 'Les titres, albums et artistes que tu aimes apparaîtront ici.'} />)}

      {tab === 'abonnements' && ((followsQ.data || []).length ? (
        <div className="artistes">{followsQ.data.map((a) => <ArtistCard key={a.user_id} artist={a} />)}</div>
      ) : <Empty text={followsQ.loading ? 'Chargement…' : 'Tu ne suis encore aucun artiste.'} />)}
    </main>
  );
}

function Empty({ text }) {
  return (
    <div className="vide-bloc">
      <p>{text}</p>
      <Link className="pill plein" to="/browse">Découvrir le catalogue</Link>
    </div>
  );
}
