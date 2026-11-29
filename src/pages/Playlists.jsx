/**
 * Les playlists. La liste donne envie de lancer : chaque playlist a sa mosaïque de pochettes et se joue
 * directement depuis sa carte ; celle du moment est mise en avant. La page d'une playlist s'ouvre sur un grand
 * en-tête, garde la liste propre (on n'affiche les commandes qu'en mode « Organiser ») et propose de quoi
 * la prolonger.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePlayer } from '../audio/Player.jsx';
import { TrackRow } from '../components/Cards.jsx';
import Cover from '../components/Cover.jsx';
import { HeartIcon, PauseIcon, PlayIcon, PlusIcon, ShuffleIcon, TrashIcon, UpIcon } from '../components/Icons.jsx';
import Modal from '../components/Modal.jsx';
import { api, asList, useApi } from '../lib/api.js';
import { genreTags, longTime, priceLabel } from '../lib/format.js';
import { shuffled, usePage } from '../lib/page.js';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import { Missing } from './NotFound.jsx';

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const total = (tracks) => tracks.reduce((n, t) => n + (Number(t.duration) || 0), 0);

/** Quatre pochettes en carré ; moins de quatre titres : la première en grand ; aucun : l'empreinte de la playlist. */
export function Mosaic({ playlist, tracks = [], className = '' }) {
  const four = tracks.length >= 4;
  return (
    <div className={`collage ${four ? 'quatre' : ''} ${className}`}>
      {tracks.length === 0 ? <Cover item={playlist} /> : (four ? tracks.slice(0, 4) : tracks.slice(0, 1)).map((t) => <Cover key={t.track_id} item={t} />)}
    </div>
  );
}

/** Trois barres qui dansent : « en cours de lecture ». */
const Live = () => <span className="en-cours" aria-label="En cours de lecture"><i /><i /><i /></span>;

/** Joue une playlist depuis sa carte, sans l'ouvrir : on charge ses titres au premier clic. */
function usePlayList() {
  const player = usePlayer();
  const toast = useToast();
  return (playlist, { mix = false } = {}) => {
    const here = player.playing && playlist.track_ids?.includes(player.track?.track_id);
    if (here) return player.toggle();
    return api
      .get(`/playlists/${playlist.playlist_id}`)
      .then((full) => {
        const list = mix ? shuffled(full.tracks || []) : full.tracks || [];
        if (!list.length) return toast.fail(new Error('Cette playlist est vide pour l’instant'));
        return player.toggle(list[0], list);
      })
      .catch(toast.fail);
  };
}

function NewPlaylist({ onClose }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', description: '' });
  const create = (e) => {
    e.preventDefault();
    api.post('/playlists', f).then((p) => navigate(`/playlist/${p.playlist_id}`)).catch(toast.fail);
  };
  return (
    <Modal title="Nouvelle playlist" onClose={onClose}>
      <form className="formulaire" onSubmit={create}>
        <label className="champ-bloc" htmlFor="np-name"><span>Nom</span><input className="saisie" id="np-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Dimanche matin, Route de nuit…" required maxLength={80} autoFocus /></label>
        <label className="champ-bloc" htmlFor="np-desc"><span>Description (facultatif)</span><textarea className="saisie" id="np-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={300} placeholder="L’ambiance, le moment, pour qui…" /></label>
        <button type="submit" className="pill plein large">Créer et ajouter des titres</button>
      </form>
    </Modal>
  );
}

function PlaylistCard({ playlist, covers, onPlay }) {
  const player = usePlayer();
  const here = playlist.track_ids?.includes(player.track?.track_id);
  const on = here && player.playing;
  const n = playlist.track_ids?.length || 0;
  return (
    <article className={`liste-carte ${here ? 'ici' : ''}`} data-rv>
      <div className="liste-visuel">
        <Link to={`/playlist/${playlist.playlist_id}`} aria-label={playlist.name} data-tilt><Mosaic playlist={playlist} tracks={covers} /></Link>
        {n > 0 && (
          <button type="button" className="jouer liste-jouer" aria-pressed={on} aria-label={on ? 'Mettre en pause' : `Lancer ${playlist.name}`} onClick={() => onPlay(playlist)}>
            {on ? <PauseIcon /> : <PlayIcon />}
          </button>
        )}
      </div>
      <h3><Link to={`/playlist/${playlist.playlist_id}`}>{playlist.name}</Link>{on && <Live />}</h3>
      <p className="qui">{n ? plural(n, 'titre') : 'Vide pour l’instant'}{playlist.description ? ` · ${playlist.description}` : ''}</p>
    </article>
  );
}

export function Playlists() {
  usePage('Playlists');
  const player = usePlayer();
  const { likes } = useAuth();
  const play = usePlayList();
  const [creating, setCreating] = useState(false);
  const { data, loading } = useApi('/playlists');
  const lists = data || [];
  // Les pochettes des mosaïques (quatre premiers titres de chaque playlist) et les titres aimés, en une requête.
  const liked = [...likes.track];
  const wanted = useMemo(() => [...new Set([...lists.flatMap((p) => p.track_ids.slice(0, 4)), ...liked])], [lists, liked.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const tracksQ = useApi(wanted.length ? '/tracks' : null, { ids: wanted.join(','), limit: 200 }, (d) => asList(d, 'tracks'));
  const byId = useMemo(() => new Map((tracksQ.data || []).map((t) => [t.track_id, t])), [tracksQ.data]);
  const coversOf = (p) => p.track_ids.slice(0, 4).map((id) => byId.get(id)).filter(Boolean);
  const likedTracks = liked.map((id) => byId.get(id)).filter(Boolean);
  const likedOn = player.playing && likes.track.has(player.track?.track_id);

  // À la une : celle qu'on écoute en ce moment, sinon la plus récente qui a des titres.
  const feature = lists.find((p) => p.track_ids.includes(player.track?.track_id)) || lists.find((p) => p.track_ids.length);
  const featureQ = useApi(feature ? `/playlists/${feature.playlist_id}` : null);
  const featureTracks = featureQ.data?.tracks || [];
  const featureOn = feature && player.playing && feature.track_ids.includes(player.track?.track_id);

  return (
    <main className="page wrap listes">
      <header className="listes-tete">
        <div>
          <span className="mono">Tes sélections</span>
          <h1>Playlists</h1>
          <p>Tes ambiances, prêtes à lancer d’un geste.</p>
        </div>
        <button type="button" className="pill accent" onClick={() => setCreating(true)}><PlusIcon /> Nouvelle playlist</button>
      </header>

      {loading ? (
        <p className="vide">Chargement…</p>
      ) : (
        <>
          {feature && (
            <section className="une-liste" data-rv>
              <Link className="une-liste-visuel" to={`/playlist/${feature.playlist_id}`} aria-label={feature.name}>
                <Mosaic playlist={feature} tracks={featureTracks.length ? featureTracks : coversOf(feature)} />
              </Link>
              <div className="une-liste-txt">
                <span className="mono">{featureOn ? 'En ce moment' : 'À écouter maintenant'}</span>
                <h2><Link to={`/playlist/${feature.playlist_id}`}>{feature.name}</Link></h2>
                {feature.description && <p>{feature.description}</p>}
                <p className="mono une-liste-faits">{[plural(feature.track_ids.length, 'titre'), total(featureTracks) ? longTime(total(featureTracks)) : '', [...new Set(featureTracks.map((t) => t.artist_name))].slice(0, 3).join(', ')].filter(Boolean).join(' · ')}</p>
                <div className="ligne">
                  <button type="button" className="pill plein" onClick={() => play(feature)}>{featureOn ? <PauseIcon /> : <PlayIcon />} {featureOn ? 'Pause' : 'Lecture'}</button>
                  {feature.track_ids.length > 2 && <button type="button" className="pill fil" onClick={() => play(feature, { mix: true })}><ShuffleIcon /> Aléatoire</button>}
                </div>
              </div>
            </section>
          )}

          <h2 className="mono listes-titre">Toutes tes playlists · {lists.length + (likedTracks.length ? 1 : 0)}</h2>
          <div className="listes-grille">
            {likedTracks.length > 0 && (
              <article className={`liste-carte aimes ${likedOn ? 'ici' : ''}`} data-rv>
                <div className="liste-visuel">
                  <Link to="/library?tab=aimes" className="collage coeur" aria-label="Titres aimés"><HeartIcon filled /></Link>
                  <button type="button" className="jouer liste-jouer" aria-pressed={likedOn} aria-label={likedOn ? 'Mettre en pause' : 'Lancer les titres aimés'} onClick={() => (likedOn ? player.toggle() : player.toggle(likedTracks[0], likedTracks))}>
                    {likedOn ? <PauseIcon /> : <PlayIcon />}
                  </button>
                </div>
                <h3><Link to="/library?tab=aimes">Titres aimés</Link>{likedOn && <Live />}</h3>
                <p className="qui">{plural(likedTracks.length, 'titre')} · mis à jour à chaque j’aime</p>
              </article>
            )}
            {lists.map((p) => <PlaylistCard key={p.playlist_id} playlist={p} covers={coversOf(p)} onPlay={play} />)}
            <button type="button" className="liste-carte nouvelle" onClick={() => setCreating(true)}>
              <span className="collage"><PlusIcon /></span>
              <b>Nouvelle playlist</b>
              <span className="qui">Un moment, une humeur, une route</span>
            </button>
          </div>
          {lists.length === 0 && <p className="aide listes-aide">Crée ta première playlist, puis ajoute des titres depuis leur fiche avec « Playlist », ou depuis les suggestions de la playlist.</p>}
        </>
      )}
      {creating && <NewPlaylist onClose={() => setCreating(false)} />}
    </main>
  );
}

export function Playlist() {
  const { playlistId } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const player = usePlayer();
  const { data: p, error, loading } = useApi(`/playlists/${playlistId}`);
  const catalogue = useApi('/tracks', { limit: 200 }, (d) => asList(d, 'tracks'));
  const [edit, setEdit] = useState(null);
  const [tidy, setTidy] = useState(false); // mode « Organiser » : monter, descendre, retirer
  usePage(p?.name || 'Playlist');

  // Pour prolonger : les titres des mêmes artistes ou des mêmes genres, pas encore dedans.
  const ideas = useMemo(() => {
    if (!p) return [];
    const inside = new Set(p.tracks.map((t) => t.track_id));
    const artists = new Set(p.tracks.map((t) => t.artist_id));
    const genres = new Set(p.tracks.flatMap((t) => genreTags(t.genre)));
    const pool = (catalogue.data || []).filter((t) => !inside.has(t.track_id) && t.status !== 'draft');
    const score = (t) => (artists.has(t.artist_id) ? 2 : 0) + (genreTags(t.genre).some((g) => genres.has(g)) ? 1 : 0);
    return [...pool].sort((a, b) => score(b) - score(a) || (b.play_count || 0) - (a.play_count || 0)).slice(0, 6);
  }, [p, catalogue.data]);

  if (error) return <Missing what={error.status === 403 ? 'Cette playlist est privée, elle' : 'Cette playlist'} />;
  if (loading || !p) return <main className="page wrap"><p className="vide">Chargement…</p></main>;

  const base = `/playlists/${p.playlist_id}`;
  const here = p.tracks.some((t) => t.track_id === player.track?.track_id);
  const on = here && player.playing;
  const length = total(p.tracks);
  const save = (e) => {
    e.preventDefault();
    api.put(base, edit).then(() => (setEdit(null), toast.ok('Playlist mise à jour'))).catch(toast.fail);
  };
  const remove = () => window.confirm(`Supprimer la playlist « ${p.name} » ? Les titres restent dans ta bibliothèque.`) && api.del(base).then(() => (toast.ok('Playlist supprimée'), navigate('/playlists'))).catch(toast.fail);
  const move = (i, dir) => {
    const ids = p.tracks.map((t) => t.track_id);
    [ids[i + dir], ids[i]] = [ids[i], ids[i + dir]];
    api.put(`${base}/tracks`, { track_ids: ids }).catch(toast.fail);
  };
  const add = (t) => api.post(`${base}/tracks`, { track_id: t.track_id }).then(() => toast.ok(`« ${t.title} » ajouté`)).catch(toast.fail);
  const playAll = () => (here ? player.toggle() : p.tracks.length && player.toggle(p.tracks[0], p.tracks));
  const mix = () => {
    const list = shuffled(p.tracks);
    player.toggle(list[0], list);
  };
  const cover = p.tracks[0];

  return (
    <main className="page wrap liste-page">
      <header className="liste-une">
        {cover && <div className="liste-fond" aria-hidden="true"><Cover item={cover} width="320" height="320" /></div>}
        <Mosaic playlist={p} tracks={p.tracks} className="liste-une-visuel" />
        <div className="liste-une-txt">
          <span className="mono">Playlist privée · {plural(p.tracks.length, 'titre')}{length ? ` · ${longTime(length)}` : ''}</span>
          {edit ? (
            <form className="formulaire" onSubmit={save}>
              <input className="saisie" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="Nom" required maxLength={80} />
              <textarea className="saisie" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} aria-label="Description" rows={2} maxLength={300} placeholder="Description (facultatif)" />
              <div className="ligne"><button type="submit" className="pill plein">Enregistrer</button><button type="button" className="pill fil" onClick={() => setEdit(null)}>Annuler</button></div>
            </form>
          ) : (
            <>
              <h1>{p.name}</h1>
              {p.description && <p className="fiche-desc">{p.description}</p>}
            </>
          )}
          <div className="liste-actions">
            {p.tracks.length > 0 && (
              <button type="button" className="jouer liste-lecture" aria-pressed={on} aria-label={on ? 'Mettre en pause' : 'Lancer la playlist'} onClick={playAll}>
                {on ? <PauseIcon /> : <PlayIcon />}
              </button>
            )}
            {p.tracks.length > 2 && <button type="button" className="pill fil" onClick={mix}><ShuffleIcon /> Aléatoire</button>}
            {p.tracks.length > 1 && <button type="button" className="pill fil" aria-pressed={tidy} onClick={() => setTidy(!tidy)}>{tidy ? 'Terminé' : 'Organiser'}</button>}
            {!edit && <button type="button" className="txt-lien" onClick={() => setEdit({ name: p.name, description: p.description || '' })}>Renommer</button>}
            <button type="button" className="txt-lien danger" onClick={remove}>Supprimer</button>
          </div>
        </div>
      </header>

      {p.tracks.length ? (
        <ol className={`pistes ${tidy ? 'rangement' : ''}`}>
          {p.tracks.map((t, i) => (
            <TrackRow key={t.track_id} track={t} queue={p.tracks} index={i}>
              {tidy ? (
                <>
                  <button type="button" className="rond" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Monter ${t.title}`}><UpIcon /></button>
                  <button type="button" className="rond bas" onClick={() => move(i, 1)} disabled={i === p.tracks.length - 1} aria-label={`Descendre ${t.title}`}><UpIcon /></button>
                  <button type="button" className="rond" onClick={() => api.del(`${base}/tracks/${t.track_id}`).catch(toast.fail)} aria-label={`Retirer ${t.title}`}><TrashIcon /></button>
                </>
              ) : t.file_url ? <span className="prix acquis">À toi</span> : <span className="prix">{priceLabel(t)}</span>}
            </TrackRow>
          ))}
        </ol>
      ) : (
        <p className="vide">Cette playlist est vide. Commence avec les suggestions ci-dessous, ou ajoute des titres depuis leur fiche avec « Playlist ».</p>
      )}

      {ideas.length > 0 && (
        <section className="suite">
          <div className="suite-tete">
            <h2 className="mono">{p.tracks.length ? 'Pour prolonger l’écoute' : 'Pour commencer'}</h2>
          </div>
          <ol className="pistes idees">
            {ideas.map((t) => (
              <TrackRow key={t.track_id} track={t} queue={ideas}>
                <button type="button" className="pill fil petit" onClick={() => add(t)}><PlusIcon /> Ajouter</button>
              </TrackRow>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}
