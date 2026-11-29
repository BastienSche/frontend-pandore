/**
 * Espace artiste : aperçu, statistiques, titres, albums, cagnotte, profil public.
 * Toutes les données de l'ancien tableau de bord y sont : écoutes et temps d'écoute, ventes, ajouts gratuits,
 * j'aime, revenus par titre et par album, périodes 7 et 30 jours, crédits, mastering, répartition des revenus.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bars, Funnel, Meter, Ranked, Segments, SortTable, Stat, Tabs } from '../components/Charts.jsx';
import { AlbumWizard, TrackWizard } from '../components/Studio.jsx';
import Cover from '../components/Cover.jsx';
import { ShareButton } from '../components/Actions.jsx';
import { TrashIcon } from '../components/Icons.jsx';
import Modal from '../components/Modal.jsx';
import PlayButton from '../components/PlayButton.jsx';
import { REAL, api, mediaUrl, useApi } from '../lib/api.js';
import { usePage } from '../lib/page.js';
import { artistAvatar, customAvatar } from '../lib/fingerprint.js';
import { MIX, clock, count, euros, fullDate, longTime, percent, priceLabel, priceMode, shortDate } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import GenrePicker from '../components/GenrePicker.jsx';
import { isStripeUrl } from '../lib/safe.js';

const MODES = [['gratuit', 'Gratuit'], ['fixe', 'Prix fixe'], ['libre', 'Prix libre'], ['libre-min', 'Prix libre avec minimum']];
const plural = (n, one, many = `${one}s`) => `${count(n)} ${n > 1 ? many : one}`;
const Field = ({ id, label, children, wide }) => <label className={`champ-bloc ${wide ? 'plein' : ''}`} htmlFor={id}><span>{label}</span>{children}</label>;

/** Rythme récent : la moyenne par jour des 7 derniers jours face à celle des 30 derniers. */
function pace(s) {
  const week = s.periods.d7.revenue_cents / 7;
  const month = s.periods.d30.revenue_cents / 30;
  if (!month) return null;
  const change = week / month - 1;
  return { up: change >= 0, text: `${change >= 0 ? '+' : '−'}${Math.abs(Math.round(change * 100))} % sur 7 jours` };
}

function Overview({ go }) {
  const { user } = useAuth();
  const { data: s } = useApi('/artist/stats');
  const { data: w } = useApi('/artist/wallet');
  const { data: c } = useApi('/artist/stripe/connect/status');
  const { data: profile } = useApi('/artist/profile');
  const { data: race } = useApi('/contests/current');
  if (!s) return <p className="vide">Chargement…</p>;
  const o = s.overview;
  const ready = Boolean(c?.payouts_enabled);
  const balance = w?.balance_cents || 0;
  const floor = w?.min_payout_cents || 1000;
  const earners = [...s.tracks.map((t) => ({ key: t.track_id, label: t.title, value: t.revenue_cents, sub: plural(t.sales, 'vente'), to: `/track/${t.track_id}` })), ...s.albums.map((a) => ({ key: a.album_id, label: a.title, value: a.revenue_cents, sub: `album · ${plural(a.sales, 'vente')}`, to: `/album/${a.album_id}` }))].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const top = [...s.tracks].sort((a, b) => b.plays - a.plays).slice(0, 5);
  const most = Math.max(1, top[0]?.plays || 0);
  const todo = [
    c && !ready && { text: 'Active les retraits pour recevoir tes revenus', tab: 'cagnotte', cta: 'Activer' },
    ready && balance >= floor && { text: `Ta cagnotte de ${euros(balance)} peut être retirée`, tab: 'cagnotte', cta: 'Retirer' },
    s.tracks.filter((t) => t.status !== 'published' && t.has_audio).length > 0 && { text: `${plural(s.tracks.filter((t) => t.status !== 'published' && t.has_audio).length, 'titre prêt', 'titres prêts')} à publier`, tab: 'titres', cta: 'Publier' },
    s.tracks.filter((t) => !t.has_audio).length > 0 && { text: `${plural(s.tracks.filter((t) => !t.has_audio).length, 'titre')} sans fichier audio`, tab: 'titres', cta: 'Compléter' },
    s.tracks.filter((t) => !t.cover_url && !t.album_id).length > 0 && { text: `${plural(s.tracks.filter((t) => !t.cover_url && !t.album_id).length, 'titre')} sans pochette`, tab: 'titres', cta: 'Ajouter' },
    s.tracks.filter((t) => !t.genre).length > 0 && { text: `${plural(s.tracks.filter((t) => !t.genre).length, 'titre')} sans genre : ils ne sortent pas dans les filtres`, tab: 'titres', cta: 'Compléter' },
    profile && !profile.bio && { text: 'Ton profil public n’a pas de bio', tab: 'profil', cta: 'Écrire' },
    profile && !customAvatar(profile) && { text: 'Ton profil public affiche le logo Kloud : ajoute ta photo', tab: 'profil', cta: 'Ajouter' },
    profile && profile.links.length === 0 && { text: 'Aucun lien sur ton profil (Instagram, site…)', tab: 'profil', cta: 'Ajouter' },
  ].filter(Boolean);
  const board = race?.contest?.phase === 'live' ? race.leaderboard || [] : null;
  const me = board?.find((r) => r.artist_id === user.user_id);
  const ahead = me && board.find((r) => r.rank === me.rank - 1);

  return (
    <>
      <div className="vedette">
        <section className="bloc phare" data-rv>
          <span className="mono">Revenus nets, depuis le début</span>
          <p className="geant">{euros(o.revenue_cents)}</p>
          <p className="aide">Ce qui te revient après la commission de 5 %, sur {plural(o.sales, 'vente')}.</p>
          <dl className="periodes">
            <div><dt>7 derniers jours</dt><dd>{euros(s.periods.d7.revenue_cents)}</dd><small>{plural(s.periods.d7.sales, 'vente')} · {plural(s.periods.d7.library_adds, 'ajout')}</small></div>
            <div><dt>30 derniers jours</dt><dd>{euros(s.periods.d30.revenue_cents)}</dd><small>{plural(s.periods.d30.sales, 'vente')} · {plural(s.periods.d30.library_adds, 'ajout')}</small></div>
            {pace(s) && <div><dt>Rythme</dt><dd className={pace(s).up ? 'hausse' : 'baisse'}>{pace(s).up ? '▲' : '▼'} {pace(s).text.replace(' sur 7 jours', '')}</dd><small>moyenne par jour, 7 jours face à 30</small></div>}
          </dl>
          {s.series.length > 0 && <Bars data={s.series} value={(d) => d.revenue_cents} label={(d) => shortDate(d.day)} format={euros} height={96} />}
        </section>
        <section className="bloc cagnotte-carte" data-rv>
          <span className="mono">Cagnotte disponible</span>
          <p className="geant petit">{euros(balance)}</p>
          <Meter value={balance} max={floor} label="Cagnotte face au seuil de retrait" format={euros} />
          <p className="aide">{!c ? 'Chargement…' : !ready ? 'Les retraits ne sont pas encore activés.' : balance >= floor ? 'Le seuil est atteint : tu peux retirer.' : `Encore ${euros(floor - balance)} avant le premier retrait.`}</p>
          <button type="button" className={`pill ${ready && balance < floor ? 'fil' : 'accent'}`} onClick={() => go('cagnotte')}>{!ready ? 'Activer les retraits' : balance >= floor ? 'Retirer' : 'Voir la cagnotte'}</button>
        </section>
      </div>

      <div className="stats six">
        <Stat label="Écoutes" value={count(o.plays)} note={`${longTime(o.listen_sec)} d’écoute cumulée`} />
        <Stat label="Ventes" value={count(o.sales)} note="achats payants" />
        <Stat label="Ajouts gratuits" value={count(o.library_adds)} note="titres pris sans payer" />
        <Stat label="J’aime" value={count(o.likes)} note="titres et albums" />
        <Stat label="Abonnés" value={count(o.followers)} note="prévenus à chaque sortie" />
        <Stat label="Catalogue" value={count(o.tracks)} note={`${plural(o.published, 'publié')} · ${plural(o.drafts, 'brouillon')} · ${plural(o.albums, 'album')}`} />
      </div>

      <div className="deux-col large">
        <section className="bloc" data-rv>
          <h2>Du son à la vente</h2>
          <Funnel of="des écoutes" format={count} steps={[{ label: 'Écoutes', value: o.plays, note: 'extraits et titres entiers' }, { label: 'J’aime', value: o.likes }, { label: 'Ajouts gratuits', value: o.library_adds }, { label: 'Ventes', value: o.sales }]} />
          <p className="aide">{o.plays ? `Une vente toutes les ${count(Math.round(o.plays / Math.max(1, o.sales)))} écoutes, pour ${euros(Math.round(o.revenue_cents / Math.max(1, o.sales)))} en moyenne par vente.` : 'Les premières écoutes arriveront dès que tes titres seront publiés.'}</p>
        </section>
        <section className="bloc" data-rv>
          <h2>D’où viennent tes revenus</h2>
          <Ranked rows={earners.slice(0, 6)} format={euros} empty="Pas encore de vente payante. Les ajouts gratuits ne rapportent rien, mais ils comptent dans tes écoutes." />
          {earners.length > 6 && <button type="button" className="lien-discret" onClick={() => go('stats')}>Voir les {earners.length} sources</button>}
        </section>
      </div>

      <div className="deux-col large">
        <section className="bloc" data-rv>
          <div className="ligne entre"><h2>Tes titres les plus écoutés</h2><button type="button" className="lien-discret" onClick={() => go('stats')}>Tout voir</button></div>
          {top.length === 0 ? <p className="aide">Aucun titre pour l’instant.</p> : (
            <ol className="palmares">
              {top.map((t, i) => (
                <li key={t.track_id}>
                  <span className="rg">{i + 1}</span>
                  <Cover item={t} width="44" height="44" />
                  <div className="piste-txt"><Link to={`/track/${t.track_id}`}>{t.title}</Link><span className="qui">{plural(t.plays, 'écoute')} · {plural(t.sales, 'vente')} · {euros(t.revenue_cents)}</span></div>
                  <i style={{ width: `${Math.max(2, (t.plays / most) * 100)}%` }} />
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className="blocs">
          <section className="bloc" data-rv>
            <h2>À faire</h2>
            {todo.length === 0 ? <p className="aide">Tout est en ordre. Ton catalogue est complet et tes retraits sont prêts.</p> : (
              <ul className="taches">
                {todo.map((t) => <li key={t.text}><span>{t.text}</span><button type="button" className="pill fil petit" onClick={() => go(t.tab)}>{t.cta}</button></li>)}
              </ul>
            )}
          </section>
          {board && (
            <section className="bloc" data-rv>
              <h2>Concours en cours</h2>
              {me ? (
                <p className="concours-rang"><b>{me.rank}<sup>{me.rank === 1 ? 'er' : 'e'}</sup></b><span>sur {board.length} artistes, avec {euros(me.revenue_cents)} de ventes.{!ahead ? ' Tu mènes la course.' : ahead.revenue_cents > me.revenue_cents ? ` Il te manque ${euros(ahead.revenue_cents - me.revenue_cents)} pour passer devant ${ahead.artist_name}.` : ` Tu es à égalité avec ${ahead.artist_name}.`}</span></p>
              ) : <p className="aide">Tu n’es pas encore classé. Une vente payante pendant le concours suffit pour entrer.</p>}
              <Link className="lien-discret" to="/concours">{race.contest.title || 'Course aux revenus'} : voir le classement</Link>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Insights() {
  const { data: s } = useApi('/artist/stats');
  const modes = useMemo(() => {
    const n = { gratuit: 0, fixe: 0, libre: 0, 'libre-min': 0 };
    (s?.tracks || []).forEach((t) => (n[priceMode(t)] += 1));
    return MODES.map(([id, label]) => ({ label, value: n[id] }));
  }, [s]);
  const genres = useMemo(() => {
    const by = new Map();
    (s?.tracks || []).forEach((t) => {
      const g = String(t.genre || '').split(/[,;/]+/)[0].trim() || 'Sans genre';
      by.set(g, { key: g, label: g, value: (by.get(g)?.value || 0) + t.plays, n: (by.get(g)?.n || 0) + 1 });
    });
    return [...by.values()].sort((a, b) => b.value - a.value).slice(0, 6).map((g) => ({ ...g, sub: plural(g.n, 'titre') }));
  }, [s]);
  if (!s) return <p className="vide">Chargement…</p>;
  const o = s.overview;
  const priced = s.tracks.filter((t) => priceMode(t) === 'fixe');
  const cell = (t, href) => <span className="cellule"><Cover item={t} width="36" height="36" /><span><Link to={href}>{t.title}</Link><small>{t.status === 'published' ? 'Publié' : 'Brouillon'} · {priceLabel(t)}</small></span></span>;
  const shared = [
    { key: 'plays', label: 'Écoutes', num: true, bar: true, value: (t) => t.plays, render: (t) => count(t.plays) },
    { key: 'sales', label: 'Ventes', num: true, value: (t) => t.sales },
    { key: 'adds', label: 'Ajouts', num: true, value: (t) => t.library_adds },
    { key: 'likes', label: 'J’aime', num: true, value: (t) => t.likes },
    { key: 'conv', label: 'Conversion', num: true, value: (t) => (t.plays ? (t.sales + t.library_adds) / t.plays : 0), render: (t) => percent(t.sales + t.library_adds, t.plays) },
    { key: 'rev', label: 'Revenus', num: true, bar: true, value: (t) => t.revenue_cents, render: (t) => euros(t.revenue_cents) },
  ];
  return (
    <>
      <div className="deux-col large">
        {[['7 derniers jours', s.periods.d7], ['30 derniers jours', s.periods.d30]].map(([label, p]) => (
          <section className="bloc" key={label} data-rv>
            <h2>{label}</h2>
            <dl className="periodes">
              <div><dt>Revenus nets</dt><dd>{euros(p.revenue_cents)}</dd></div>
              <div><dt>Ventes</dt><dd>{count(p.sales)}</dd></div>
              <div><dt>Ajouts gratuits</dt><dd>{count(p.library_adds)}</dd></div>
            </dl>
          </section>
        ))}
      </div>

      {s.series.length > 0 && (
        <div className="deux-col large">
          <section className="bloc" data-rv><h2>Écoutes par jour · 30 jours</h2><Bars data={s.series} value={(d) => d.plays} label={(d) => shortDate(d.day)} format={(v) => plural(v, 'écoute')} color="var(--ambre)" /></section>
          <section className="bloc" data-rv><h2>Revenus nets par jour · 30 jours</h2><Bars data={s.series} value={(d) => d.revenue_cents} label={(d) => shortDate(d.day)} format={euros} /></section>
        </div>
      )}

      <section className="bloc" data-rv>
        <div className="ligne entre"><h2>Performance par titre</h2><span className="aide">Clique un en-tête pour trier.</span></div>
        <SortTable
          rowKey={(t) => t.track_id}
          rows={s.tracks}
          initial={['plays', -1]}
          columns={[
            { key: 'title', label: 'Titre', value: (t) => t.title, render: (t) => cell(t, `/track/${t.track_id}`) },
            shared[0],
            { key: 'time', label: 'Temps écouté', num: true, value: (t) => t.listen_sec, render: (t) => longTime(t.listen_sec) },
            { key: 'len', label: 'Durée', num: true, value: (t) => t.duration, render: (t) => (t.duration ? clock(t.duration) : '—') },
            ...shared.slice(1),
          ]}
          empty="Aucun titre pour l’instant."
        />
      </section>

      {s.albums.length > 0 && (
        <section className="bloc" data-rv>
          <h2>Performance par album</h2>
          <SortTable
            rowKey={(a) => a.album_id}
            rows={s.albums}
            initial={['rev', -1]}
            columns={[
              { key: 'title', label: 'Album', value: (a) => a.title, render: (a) => cell(a, `/album/${a.album_id}`) },
              { key: 'n', label: 'Titres', num: true, value: (a) => a.track_count },
              ...shared,
            ]}
          />
        </section>
      )}

      <div className="deux-col large">
        <section className="bloc" data-rv>
          <h2>Tes prix</h2>
          <Segments parts={modes} format={(v) => plural(v, 'titre')} />
          <p className="aide">{priced.length ? `Prix fixe moyen : ${euros(Math.round(priced.reduce((n, t) => n + Number(t.price), 0) / priced.length))}. ` : ''}{o.sales ? `Panier moyen : ${euros(Math.round(o.revenue_cents / o.sales))} net par vente.` : ''}</p>
        </section>
        <section className="bloc" data-rv>
          <h2>Écoutes par genre</h2>
          <Ranked rows={genres} format={(v) => plural(v, 'écoute')} />
        </section>
      </div>
    </>
  );
}

const FILTERS = [['tous', 'Tous'], ['published', 'Publiés'], ['draft', 'Brouillons']];

function Tracks() {
  const toast = useToast();
  const { data } = useApi('/artist/tracks');
  const { data: s } = useApi('/artist/stats');
  const { data: albums } = useApi('/artist/albums');
  const [edit, setEdit] = useState(undefined); // undefined = fermé, null = nouveau
  const [show, setShow] = useState('tous');
  const [q, setQ] = useState('');
  const stat = useMemo(() => new Map((s?.tracks || []).map((t) => [t.track_id, t])), [s]);
  const list = (data || []).filter((t) => (show === 'tous' || (show === 'published') === (t.status === 'published')) && t.title.toLowerCase().includes(q.trim().toLowerCase()));
  const publish = (t, published) => api.put(`/artist/tracks/${t.track_id}/publish`, { published }).then(() => toast.ok(published ? 'Titre publié' : 'Titre repassé en brouillon')).catch(toast.fail);
  const remove = (t) => window.confirm(`Supprimer « ${t.title} » ? Ceux qui l’ont acheté le gardent.`) && api.del(`/tracks/${t.track_id}`).then(() => toast.ok('Titre supprimé')).catch(toast.fail);
  return (
    <>
      <div className="outils">
        <div className="choix">{FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>)}</div>
        <input className="saisie" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un titre" aria-label="Chercher dans tes titres" />
        <button type="button" className="pill accent" onClick={() => setEdit(null)}>Ajouter un titre</button>
      </div>
      <ul className="gestion riche">
        {list.map((t) => {
          const k = stat.get(t.track_id);
          const missing = [!t.file_url && 'sans audio', !t.cover_url && !t.album_id && 'sans pochette', !t.genre && 'sans genre'].filter(Boolean);
          return (
            <li key={t.track_id}>
              <PlayButton track={t} queue={list} className="jouer mini" />
              <Cover item={t} width="56" height="56" />
              <div className="piste-txt">
                <b>{t.title}</b>
                <span className="qui">{[t.genre, priceLabel(t), t.duration ? clock(t.duration) : '', MIX[t.mix_version], t.availability === 'exclusive' ? 'Exclu Kloud' : ''].filter(Boolean).join(' · ')}</span>
                {missing.length > 0 && <span className="alerte">{missing.join(' · ')}</span>}
              </div>
              <dl className="mini-stats">
                <div><dt>Écoutes</dt><dd>{count(k?.plays ?? t.play_count ?? 0)}</dd></div>
                <div><dt>Ventes</dt><dd>{k ? k.sales : '—'}</dd></div>
                <div><dt>Revenus</dt><dd>{k ? euros(k.revenue_cents) : '—'}</dd></div>
              </dl>
              <span className={`etat ${t.status}`}>{t.status === 'published' ? 'Publié' : 'Brouillon'}</span>
              <div className="ligne">
                <button type="button" className="pill fil petit" onClick={() => publish(t, t.status !== 'published')}>{t.status === 'published' ? 'Dépublier' : 'Publier'}</button>
                <button type="button" className="pill fil petit" onClick={() => setEdit(t)}>Modifier</button>
                <button type="button" className="rond" onClick={() => remove(t)} aria-label={`Supprimer ${t.title}`}><TrashIcon /></button>
              </div>
            </li>
          );
        })}
        {data && list.length === 0 && <li className="vide">{data.length ? 'Aucun titre ne correspond.' : 'Aucun titre pour l’instant. Un titre se publie dès qu’il a un fichier audio.'}</li>}
      </ul>
      {edit !== undefined && <TrackWizard track={edit} albums={albums || []} onClose={() => setEdit(undefined)} />}
    </>
  );
}

function Albums() {
  const toast = useToast();
  const { data } = useApi('/artist/albums');
  const tracksQ = useApi('/artist/tracks');
  const { data: s } = useApi('/artist/stats');
  const [edit, setEdit] = useState(undefined);
  const stat = useMemo(() => new Map((s?.albums || []).map((a) => [a.album_id, a])), [s]);
  const publish = (a, published) => api.put(`/artist/albums/${a.album_id}/publish`, { published }).then(() => toast.ok(published ? 'Album publié, ses titres aussi' : 'Album repassé en brouillon')).catch(toast.fail);
  const remove = (a) => window.confirm(`Supprimer l’album « ${a.title} » ? Ses titres restent.`) && api.del(`/albums/${a.album_id}`).then(() => toast.ok('Album supprimé')).catch(toast.fail);
  return (
    <>
      <div className="outils"><p className="aide">Publier un album publie aussi ses titres. Acheter l’album donne tous ses titres.</p><button type="button" className="pill accent" onClick={() => setEdit(null)}>Créer un album</button></div>
      <ul className="gestion riche">
        {(data || []).map((a) => {
          const k = stat.get(a.album_id);
          return (
            <li key={a.album_id}>
              <Cover item={a} width="56" height="56" />
              <div className="piste-txt"><b>{a.title}</b><span className="qui">{[plural(a.track_ids.length, 'titre'), priceLabel(a), k?.duration ? longTime(k.duration) : '', MIX[a.mix_version], a.availability === 'exclusive' ? 'Exclu Kloud' : ''].filter(Boolean).join(' · ')}</span></div>
              <dl className="mini-stats">
                <div><dt>Écoutes</dt><dd>{k ? count(k.plays) : '—'}</dd></div>
                <div><dt>Ventes</dt><dd>{k ? k.sales : '—'}</dd></div>
                <div><dt>Revenus</dt><dd>{k ? euros(k.revenue_cents) : '—'}</dd></div>
              </dl>
              <span className={`etat ${a.status}`}>{a.status === 'published' ? 'Publié' : 'Brouillon'}</span>
              <div className="ligne">
                <button type="button" className="pill fil petit" onClick={() => publish(a, a.status !== 'published')}>{a.status === 'published' ? 'Dépublier' : 'Publier'}</button>
                <button type="button" className="pill fil petit" onClick={() => setEdit(a)}>Modifier</button>
                <button type="button" className="rond" onClick={() => remove(a)} aria-label={`Supprimer ${a.title}`}><TrashIcon /></button>
              </div>
            </li>
          );
        })}
        {data?.length === 0 && <li className="vide">Aucun album pour l’instant.</li>}
      </ul>
      {edit !== undefined && <AlbumWizard album={edit} tracks={tracksQ.data || []} onClose={() => setEdit(undefined)} />}
    </>
  );
}

/** La cagnotte et les retraits. `returnTo` dit où Stripe renvoie après l'inscription : l'espace artiste ou les réglages. */
export function Wallet({ returnTo = 'dashboard' }) {
  const toast = useToast();
  const { data: w } = useApi('/artist/wallet');
  const { data: c } = useApi('/artist/stripe/connect/status');
  const ready = Boolean(c?.payouts_enabled);
  const { data: held } = useApi(ready ? '/artist/stripe/balance' : null);
  const [, setParams] = useSearchParams();
  if (!w || !c) return <p className="vide">Chargement…</p>;
  const enough = w.can_withdraw ?? w.balance_cents >= w.min_payout_cents;
  // Sur le vrai service, cette étape passe par Stripe Connect puis revient ici avec `?connect=return`.
  const onboard = () => api.post('/artist/stripe/connect/onboard', null, { return_to: returnTo }).then((r) => (isStripeUrl(r?.url) ? window.location.assign(r.url) : setParams({ tab: returnTo === 'settings' ? 'artist' : 'cagnotte', connect: 'return' }, { replace: true }))).catch(toast.fail);
  const payout = () => api.post('/artist/wallet/payout').then((p) => toast.ok(`Retrait de ${euros(p.amount_cents)} lancé`)).catch(toast.fail);
  const stripe = () => {
    // La fenêtre s'ouvre dans le clic, avant la réponse du serveur : sinon le navigateur la bloque.
    const pop = window.open('', 'kloud_stripe_express');
    api.post('/artist/stripe/login')
      .then((r) => {
        if (!isStripeUrl(r?.url)) throw new Error('Disponible sur le vrai service uniquement');
        if (pop) {
          pop.opener = null; // la page Stripe n'a pas accès à cet onglet
          pop.location.href = r.url;
        }
        else window.location.assign(r.url);
      })
      .catch((err) => (pop?.close(), toast.fail(err)));
  };
  const checks = [['Compte de paiement créé', c.has_account ?? c.details_submitted], ['Informations transmises', c.details_submitted], ['Paiements acceptés', c.charges_enabled], ['Retraits activés', c.payouts_enabled]];
  return (
    <>
      <div className="vedette">
        <section className="bloc phare" data-rv>
          <span className="mono">Cagnotte disponible</span>
          <p className="geant">{euros(w.balance_cents)}</p>
          <Meter value={w.balance_cents} max={w.min_payout_cents} label="Cagnotte face au seuil de retrait" format={euros} />
          {ready ? (
            <>
              <p className="aide">{enough ? 'Ta cagnotte peut être retirée en une fois vers ton compte.' : `Il te manque ${euros(w.min_payout_cents - w.balance_cents)} pour atteindre le seuil de retrait.`}{w.withdraw_blocked_reason ? ` ${w.withdraw_blocked_reason}` : ''}</p>
              <div className="ligne"><button type="button" className="pill accent" disabled={!enough} onClick={payout}>Retirer {euros(w.balance_cents)}</button>{REAL && <button type="button" className="pill fil" onClick={stripe}>Ouvrir mon espace Stripe</button>}</div>
            </>
          ) : (
            <>
              <p className="aide">Active les retraits pour recevoir tes revenus. {REAL ? 'L’inscription se fait chez Stripe, notre prestataire de paiement, puis tu reviens ici.' : 'Dans cette démonstration, l’activation est immédiate ; en production, c’est l’inscription Stripe Connect.'}</p>
              <div className="ligne"><button type="button" className="pill accent" onClick={onboard}>Activer les retraits</button></div>
            </>
          )}
        </section>
        <section className="bloc" data-rv>
          <h2>État des retraits</h2>
          <ul className="controles">{checks.map(([label, ok]) => <li key={label} className={ok ? 'ok' : ''}><i aria-hidden="true">{ok ? '✓' : '·'}</i><span>{label}</span><em>{ok ? 'fait' : 'à faire'}</em></li>)}</ul>
        </section>
      </div>
      <div className="stats">
        <Stat label="Total gagné" value={euros(w.total_earned_cents)} note="net, depuis le début" />
        <Stat label="Déjà retiré" value={euros(w.total_paid_out_cents)} />
        <Stat label="Seuil de retrait" value={euros(w.min_payout_cents)} />
        {held && <Stat label="En attente chez Stripe" value={euros(held.pending_cents)} note={`${euros(held.available_cents)} disponibles côté Stripe`} />}
      </div>
      <section className="bloc" data-rv>
        <h2>Sur 10 € payés par un auditeur</h2>
        <Segments parts={[{ label: 'Pour toi', value: 950 }, { label: 'Commission Kloud', value: 50, rest: true }]} format={euros} />
        <p className="aide">La commission est de {w.platform_fee_percent ?? 5} %. Aucun abonnement, aucun frais de mise en ligne.</p>
      </section>
      {w.ledger && (
        <section className="bloc" data-rv>
          <h2>Mouvements</h2>
          <ul className="mouvements">
            {w.ledger.map((e) => <li key={e.entry_id}><span>{e.kind === 'payout' ? 'Retrait' : 'Vente'} · {e.label}</span><span className="mono">{fullDate(e.created_at)}</span><b className={e.amount_cents < 0 ? 'moins' : ''}>{e.amount_cents > 0 ? '+' : ''}{euros(e.amount_cents).replace('-', '−')}</b></li>)}
            {w.ledger.length === 0 && <li className="vide">Aucune vente pour l’instant.</li>}
          </ul>
        </section>
      )}
    </>
  );
}

const LINK_KINDS = [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['spotify', 'Spotify'], ['apple', 'Apple Music'], ['soundcloud', 'SoundCloud'], ['presave', 'Pre-save'], ['website', 'Site web'], ['other', 'Autre']];

/** Le profil public de l'artiste : nom, avatar ou masque, bio, genres, liens. */
export function Profile() {
  const toast = useToast();
  const { user, refresh } = useAuth();
  const { data } = useApi('/artist/profile');
  const [f, setF] = useState(null);
  useEffect(() => {
    if (data && !f) setF({ name: data.artist_name || '', bio: data.bio, genres: data.genres.join(', '), links: [...data.links.map((l) => ({ kind: l.kind || 'website', url: l.url || '', label: l.label || '' })), { kind: 'website', url: '', label: '' }] });
  }, [data, f]);
  if (!f) return <p className="vide">Chargement…</p>;
  const link = (i, patch) => setF({ ...f, links: f.links.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
  const save = (extra = {}) => api.put('/artist/profile', { artist_name: f.name, bio: f.bio, genres: f.genres.split(',').map((g) => g.trim()).filter(Boolean), links: f.links.filter((l) => l.url), ...extra }).then(() => (refresh(), toast.ok('Profil mis à jour'))).catch(toast.fail);
  const done = [Boolean(customAvatar(data)), f.bio.trim().length > 20, f.genres.trim().length > 0, f.links.some((l) => l.url)];
  return (
    <div className="vedette">
      <section className="bloc" data-rv>
        <div className="profil-ligne">
          <img className="avatar-grand" src={artistAvatar(data)} alt="" width="84" height="84" />
          <div className="ligne">
            <label className="pill fil">{customAvatar(data) ? 'Changer la photo' : 'Importer une photo'}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && save({ avatar: e.target.files[0] })} /></label>
            {customAvatar(data) && <button type="button" className="pill fil" onClick={() => save({ avatar_url: '' })}>Revenir au logo</button>}
            <Link className="pill fil" to={`/artist/${user.user_id}`}>Voir mon profil public</Link>
            <ShareButton path={`/artist/${user.user_id}`} title={`${data.artist_name} sur Kloud`} />
          </div>
        </div>
        <form className="formulaire" onSubmit={(e) => (e.preventDefault(), save())}>
          <Field id="pf-name" label="Nom d’artiste"><input className="saisie" id="pf-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={60} /></Field>
          <Field id="pf-bio" label="Bio"><textarea className="saisie" id="pf-bio" rows={5} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={1200} /></Field>
          <GenrePicker label="Tes genres" value={f.genres} onChange={(genres) => setF({ ...f, genres })} hint="Ce que tu fais le plus. Jusqu’à 3, affichés sur ton profil." />
          <fieldset className="coches-liste">
            <legend>Liens</legend>
            {f.links.map((l, i) => (
              <div className="lien-ligne" key={i}>
                <select className="saisie" value={l.kind} onChange={(e) => link(i, { kind: e.target.value })} aria-label={`Type du lien ${i + 1}`}>{LINK_KINDS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
                <input className="saisie" type="url" value={l.url} onChange={(e) => link(i, { url: e.target.value })} placeholder="https://…" aria-label={`Adresse du lien ${i + 1}`} />
                <input className="saisie" value={l.label} onChange={(e) => link(i, { label: e.target.value })} placeholder="Nom affiché" aria-label={`Nom affiché du lien ${i + 1}`} maxLength={40} />
              </div>
            ))}
            <button type="button" className="lien-discret" onClick={() => setF({ ...f, links: [...f.links, { kind: 'website', url: '', label: '' }] })}>Ajouter un lien</button>
          </fieldset>
          <button type="submit" className="pill plein">Enregistrer</button>
        </form>
      </section>
      <section className="bloc" data-rv>
        <h2>Profil complété</h2>
        <Meter value={done.filter(Boolean).length} max={done.length} label="Éléments du profil renseignés" format={(v) => `${v} sur ${done.length}`} />
        <ul className="controles">{[['Un avatar', done[0]], ['Une bio de quelques lignes', done[1]], ['Tes genres', done[2]], ['Au moins un lien', done[3]]].map(([label, ok]) => <li key={label} className={ok ? 'ok' : ''}><i aria-hidden="true">{ok ? '✓' : '·'}</i><span>{label}</span><em>{ok ? 'fait' : 'à faire'}</em></li>)}</ul>
        <p className="aide">Un profil complet donne envie d’acheter : on achète plus volontiers à quelqu’un qu’on situe.</p>
      </section>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  usePage('Espace artiste');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { data: s } = useApi('/artist/stats');
  const tabs = [['apercu', 'Aperçu'], ['stats', 'Statistiques'], ['titres', 'Titres', s?.overview.tracks], ['albums', 'Albums', s?.overview.albums], ['cagnotte', 'Cagnotte'], ['profil', 'Profil']];
  const tab = tabs.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'apercu';
  const go = (id) => {
    setParams(id === 'apercu' ? {} : { tab: id }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // Retour de l'activation des retraits (`?connect=return`) : on confirme, puis on nettoie l'URL.
  const back = params.get('connect');
  useEffect(() => {
    if (!back) return;
    if (back === 'return') toast.ok('Retour de Stripe : l’état de tes retraits est à jour');
    if (back === 'refresh') toast.say('L’inscription Stripe n’est pas terminée : relance « Activer les retraits »');
    setParams({ tab: 'cagnotte' }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back]);
  return (
    <main className="page wrap espace">
      <header className="page-tete espace-tete">
        <img src={artistAvatar(user)} alt="" width="72" height="72" />
        <div>
          <span className="mono">Espace artiste</span>
          <h1>{user.artist_name}</h1>
        </div>
        <div className="ligne">
          <Link className="pill fil" to={`/artist/${user.user_id}`}>Profil public</Link>
          <button type="button" className="pill accent" onClick={() => go('titres')}>Gérer mes titres</button>
        </div>
      </header>
      <div className="filtres"><Tabs tabs={tabs} value={tab} onChange={go} /></div>
      <div className="blocs">
        {tab === 'apercu' && <Overview go={go} />}
        {tab === 'stats' && <Insights />}
        {tab === 'titres' && <Tracks />}
        {tab === 'albums' && <Albums />}
        {tab === 'cagnotte' && <Wallet />}
        {tab === 'profil' && <Profile />}
      </div>
    </main>
  );
}
