/**
 * Découvrir. Deux vues du même catalogue, avec les mêmes filtres :
 *   - le ciel (par défaut) : toutes les pochettes flottent en 3D, voir src/components/Sky.jsx ;
 *   - la liste : la grille classique, aussi servie quand WebGL manque ou que le mouvement est réduit.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { AlbumCard, ArtistCard, TrackCard } from '../components/Cards.jsx';
import FormIcon from '../components/FormIcon.jsx';
import Safe from '../components/Safe.jsx';
import { MOBILE } from '../lib/device.js';
import '../styles/ciel.css';

// La 3D n'est téléchargée que si le ciel s'affiche.
const Sky = lazy(() => import('../components/Sky.jsx'));
import { asList, publicArtist, useApi } from '../lib/api.js';
import { genreTags } from '../lib/format.js';
import { usePage } from '../lib/page.js';
import { useAuth } from '../state/auth.jsx';

const TABS = [['titres', 'Titres'], ['albums', 'Albums'], ['artistes', 'Artistes']];
const SORTS = [['recent', 'Nouveautés'], ['popular', 'Les plus écoutés'], ['az', 'A → Z'], ['price', 'Prix croissant']];
// Les formations du ciel proposées pour chaque onglet.
const FORMS = { titres: ['nuage', 'genres', 'artistes', 'spirale'], albums: ['nuage', 'artistes', 'spirale'], artistes: ['nuage', 'spirale'] };
const FORM_LABEL = { nuage: 'Nuage', genres: 'Genres', artistes: 'Artistes', spirale: 'Spirale' };
const FILTERS = 'kloud:browseFilters';
const stored = () => {
  try {
    return JSON.parse(localStorage.getItem(FILTERS)) || {};
  } catch {
    return {};
  }
};
const priceOf = (t) => (t.is_free_price ? Number(t.min_price) || 0 : Number(t.price) || 0);
/** « Hip-Hop », « hip hop » et « hiphop » sont le même genre. */
const genreKey = (g) => g.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Browse() {
  const { user, ownedTrack } = useAuth();
  const player = usePlayer();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { state: arrived } = useLocation();
  const fromTunnel = Boolean(arrived?.liste); // arrivée par le bout du tunnel : la liste d'abord
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'titres';
  const [text, setText] = useState(params.get('q') || '');
  const [query, setQuery] = useState(text.trim());
  // Les filtres sont mémorisés : on les retrouve en revenant sur la page.
  // Sur téléphone et au sortir du tunnel, la liste d'abord : le ciel reste à un geste, dans le rail.
  const [f, setF] = useState(() => ({ genre: '', sort: 'recent', libre: false, owned: 'all', singles: false, age: 'all', vue: calm() ? 'liste' : 'ciel', forme: 'nuage', ...stored(), ...(fromTunnel || MOBILE ? { vue: 'liste' } : {}) }));
  const [noGl, setNoGl] = useState(false);
  usePage('Découvrir');
  // Au sortir du tunnel, l'élan de la molette continuerait à faire défiler la liste : on la tient immobile
  // une seconde, le temps de voir où l'on arrive.
  const [held, setHeld] = useState(fromTunnel);
  useEffect(() => {
    if (!fromTunnel) return undefined;
    const stop = (e) => e.preventDefault();
    const keys = (e) => ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'End', 'Home'].includes(e.key) && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.preventDefault();
    const root = document.documentElement;
    window.scrollTo({ top: 0, behavior: 'instant' });
    root.style.overflow = 'hidden';
    window.addEventListener('wheel', stop, { passive: false });
    window.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('keydown', keys);
    const release = () => {
      root.style.overflow = '';
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
      window.removeEventListener('keydown', keys);
      setHeld(false);
    };
    const timer = setTimeout(release, 1000);
    return () => (clearTimeout(timer), release());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const top = useRef(null);
  const set = (patch) => setF((v) => ({ ...v, ...patch }));
  useEffect(() => {
    try {
      localStorage.setItem(FILTERS, JSON.stringify(f));
    } catch {
      // filtres non mémorisés
    }
  }, [f]);
  useEffect(() => {
    const id = setTimeout(() => setQuery(text.trim()), 280);
    return () => clearTimeout(id);
  }, [text]);

  const tracksQ = useApi('/tracks', { limit: 200 }, (d) => asList(d, 'tracks'));
  const albumsQ = useApi('/albums', { limit: 200 }, (d) => asList(d, 'albums'));
  const artistsQ = useApi('/artists', { limit: 100 }, (d) => asList(d, 'artists').map(publicArtist));
  const searchQ = useApi(query ? '/search' : null, { q: query, limit: 50 });

  const all = tracksQ.data || [];
  const genres = useMemo(() => {
    const seen = new Map();
    all.forEach((t) => genreTags(t.genre).forEach((g) => seen.set(genreKey(g), { label: seen.get(genreKey(g))?.label || g, n: (seen.get(genreKey(g))?.n || 0) + 1 })));
    // Tous les genres présents au catalogue, les plus fournis d'abord ; la rangée défile à l'horizontale.
    return [...seen.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [all]);
  const genre = genres.some(([k]) => k === f.genre) ? f.genre : '';

  const source = query ? searchQ.data : null;
  const everyArtist = artistsQ.data || [];
  const withTracks = useMemo(() => everyArtist.filter((a) => all.some((t) => t.artist_id === a.user_id)), [everyArtist, all]);
  let tracks = source ? asList(source.tracks) : all;
  const albums = source ? asList(source.albums) : albumsQ.data || [];
  const artists = source ? asList(source.artists).map(publicArtist) : withTracks;
  if (genre && !query) tracks = tracks.filter((t) => genreTags(t.genre).some((g) => genreKey(g) === genre));
  if (f.libre) tracks = tracks.filter((t) => t.is_free_price);
  if (f.singles) tracks = tracks.filter((t) => !t.album_id);
  if (f.age === '7d' || f.age === '30d') tracks = tracks.filter((t) => Date.now() - new Date(t.created_at || 0).getTime() <= (f.age === '7d' ? 7 : 30) * 864e5);
  if (user && f.owned !== 'all') tracks = tracks.filter((t) => Boolean(ownedTrack(t.track_id)) === (f.owned === 'mine'));
  if (f.sort === 'popular') tracks = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
  if (f.sort === 'az') tracks = [...tracks].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  if (f.sort === 'price') tracks = [...tracks].sort((a, b) => priceOf(a) - priceOf(b));

  const loading = query ? searchQ.loading : tab === 'albums' ? albumsQ.loading : tab === 'artistes' ? artistsQ.loading || tracksQ.loading : tracksQ.loading;
  const counts = { titres: tracks.length, albums: albums.length, artistes: artists.length };
  const shown = { titres: tracks, albums, artistes: artists }[tab];
  const ciel = f.vue !== 'liste' && !noGl;

  const tabs = (
    <div className="onglets" role="tablist">
      {TABS.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setParams(id === 'titres' ? {} : { tab: id }, { replace: true })}>
          {label} <span>{loading ? '' : counts[id]}</span>
        </button>
      ))}
    </div>
  );
  const sorter = tab === 'titres' && (
    <label className="tri-liste">
      <span className="mono">Trier</span>
      <select value={f.sort} onChange={(e) => set({ sort: e.target.value })}>{SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
    </label>
  );
  const chips = tab === 'titres' && (
    <div className="puces defile">
      {!query && <button type="button" aria-pressed={!genre} onClick={() => set({ genre: '' })}>Tous les genres</button>}
      {!query && genres.map(([k, g]) => <button key={k} type="button" aria-pressed={genre === k} onClick={() => set({ genre: genre === k ? '' : k })}>{g.label}</button>)}
      <button type="button" aria-pressed={f.libre} onClick={() => set({ libre: !f.libre })}>Prix libre</button>
      <button type="button" aria-pressed={f.singles} onClick={() => set({ singles: !f.singles })}>Hors albums</button>
      <button type="button" aria-pressed={f.age === '7d'} onClick={() => set({ age: f.age === '7d' ? 'all' : '7d' })}>7 derniers jours</button>
      <button type="button" aria-pressed={f.age === '30d'} onClick={() => set({ age: f.age === '30d' ? 'all' : '30d' })}>30 derniers jours</button>
      {user && <button type="button" aria-pressed={f.owned === 'mine'} onClick={() => set({ owned: f.owned === 'mine' ? 'all' : 'mine' })}>Déjà à moi</button>}
      {user && <button type="button" aria-pressed={f.owned === 'new'} onClick={() => set({ owned: f.owned === 'new' ? 'all' : 'new' })}>À découvrir</button>}
    </div>
  );
  const search = <input className="champ" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Un titre, un artiste, un genre" aria-label="Rechercher dans le catalogue" />;

  const forme = FORMS[tab].includes(f.forme) ? f.forme : 'nuage';
  /** Le rail des vues, à gauche : les formations du ciel, puis la liste. Le même dans les deux vues. */
  const rail = (
    <nav className={`ciel-rail ${ciel ? '' : 'rail-liste'}`} aria-label="Vue du catalogue">
      {!noGl &&
        FORMS[tab].map((id) => (
          <button key={id} type="button" aria-pressed={ciel && forme === id} onClick={() => set({ vue: 'ciel', forme: id })}>
            <FormIcon name={id} />
            {FORM_LABEL[id]}
          </button>
        ))}
      <hr />
      <button type="button" aria-pressed={!ciel} onClick={() => set({ vue: 'liste' })}>
        <FormIcon name="liste" />
        Liste
      </button>
    </nav>
  );

  if (ciel) {
    // Tout ce qui existe reste dans le ciel : ce que les filtres écartent recule au loin.
    const known = new Set(all.map((t) => t.track_id));
    const pool = { titres: source ? [...all, ...tracks.filter((t) => !known.has(t.track_id))] : all, albums: albumsQ.data || albums, artistes: source ? artists : withTracks }[tab];
    const labels = new Map(genres.map(([k, g]) => [k, g.label]));
    const groupOf =
      forme === 'genres'
        ? (t) => {
            const tags = genreTags(t.genre);
            const tag = (genre && tags.find((g) => genreKey(g) === genre)) || tags[0];
            return tag ? { key: genreKey(tag), label: labels.get(genreKey(tag)) || tag } : null;
          }
        : forme === 'artistes'
          ? (x) => ({ key: x.artist_id, label: x.artist_name })
          : undefined;
    const onGroup = (key) => (forme === 'genres' ? set({ genre: genre === key ? '' : key }) : navigate(`/artist/${key}`));
    return (
      <main className={`ciel ${player.track ? 'avec-dock' : ''}`}>
        <Safe onError={() => setNoGl(true)}>
          <Suspense fallback={null}>
            <Sky kind={tab} pool={pool} shown={shown} formation={forme} groupOf={groupOf} topRef={top} loading={loading} onGroup={onGroup} onFail={() => setNoGl(true)} />
          </Suspense>
        </Safe>
        <div className="ciel-haut" ref={top}>
          <header className="ciel-tete">
            <div>
              <span className="mono">Catalogue{loading ? '' : ` · ${counts[tab]} ${tab === 'titres' ? `titre${counts[tab] > 1 ? 's' : ''}` : tab === 'albums' ? `album${counts[tab] > 1 ? 's' : ''}` : `artiste${counts[tab] > 1 ? 's' : ''}`}`}</span>
              <h1>Découvrir</h1>
            </div>
            {search}
          </header>
          <div className="ciel-barre">
            {tabs}
            {chips}
            {sorter}
          </div>
        </div>
        {rail}
      </main>
    );
  }

  return (
    <main className={`page wrap decouvrir-liste ${noGl ? '' : 'avec-rail'} ${player.track ? 'avec-dock' : ''} ${held ? 'arrivee' : ''}`}>
      {!noGl && rail}
      <header className="page-tete">
        <span className="mono">Catalogue</span>
        <h1>Découvrir</h1>
        {search}
      </header>

      <div className="filtres">
        {tabs}
        <div className="ligne">{sorter}</div>
      </div>

      {chips}

      {loading ? (
        <p className="vide">Chargement du catalogue…</p>
      ) : counts[tab] === 0 ? (
        <p className="vide">{query ? `Aucun résultat pour « ${query} ».` : 'Aucun titre ne correspond à ces filtres.'}</p>
      ) : tab === 'titres' ? (
        <div className="grille">{tracks.map((t) => <TrackCard key={t.track_id} track={t} queue={tracks} />)}</div>
      ) : tab === 'albums' ? (
        <div className="grille">{albums.map((a) => <AlbumCard key={a.album_id} album={a} />)}</div>
      ) : (
        <div className="artistes">{artists.map((a) => <ArtistCard key={a.user_id} artist={a} />)}</div>
      )}
    </main>
  );
}
