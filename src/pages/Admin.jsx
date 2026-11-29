/** Back-office : aperçu, audience, concours, catalogue, transactions, retours, journal. */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bars, Funnel, Meter, Ranked, Segments, SortTable, Stat, Tabs } from '../components/Charts.jsx';
import Cover from '../components/Cover.jsx';
import { bytes, usePage } from '../lib/page.js';
import { TrashIcon } from '../components/Icons.jsx';
import Modal from '../components/Modal.jsx';
import { api, reload, useApi } from '../lib/api.js';
import { count, euros, fullDate, longTime, priceLabel, priceMode, shortDate, toCents } from '../lib/format.js';
import { useToast } from '../state/toast.jsx';

const TABS = [['apercu', 'Aperçu'], ['audience', 'Datas +'], ['concours', 'Concours'], ['titres', 'Titres'], ['albums', 'Albums'], ['transactions', 'Transactions'], ['retours', 'Retours'], ['journal', 'Logs']];
const PHASE = { live: 'En cours', upcoming: 'À venir', ended: 'Terminé' };

function csv(name, rows) {
  // Un titre saisi par un artiste qui commence par = + - @ serait lu comme une formule par Excel ou
  // LibreOffice (« injection CSV ») : on le préfixe d'une apostrophe, qui le garde en texte.
  const cell = (v) => {
    const t = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t) ? `'${t}` : t;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const plural = (n, one, many = `${one}s`) => `${count(n)} ${n > 1 ? many : one}`;
const rate = (v) => `${String(Math.round((Number(v) || 0) * 10) / 10).replace('.', ',')} %`;
const clockTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');

function Overview() {
  const { data: o } = useApi('/admin/overview');
  const { data: st } = useApi('/admin/storage');
  if (!o) return <p className="vide">Chargement…</p>;
  const free = o.counts.purchases - o.counts.paid;
  return (
    <>
      <div className="vedette">
        <section className="bloc phare" data-rv>
          <span className="mono">Volume encaissé, depuis le début</span>
          <p className="geant">{euros(o.money.gross_cents)}</p>
          <dl className="periodes">
            <div><dt>30 derniers jours</dt><dd>{euros(o.money_30d.gross_cents)}</dd><small>{euros(o.money_30d.fee_cents)} de commission</small></div>
            <div><dt>Panier moyen</dt><dd>{euros(o.counts.paid ? Math.round(o.money.gross_cents / o.counts.paid) : 0)}</dd><small>sur {plural(o.counts.paid, 'paiement')}</small></div>
            <div><dt>Commission</dt><dd>{rate(o.fee_percent)}</dd><small>prélevée sur chaque vente</small></div>
          </dl>
          <Bars data={o.series} value={(d) => d.gross_cents} label={(d) => shortDate(d.day)} format={euros} height={96} />
        </section>
        <section className="bloc" data-rv>
          <h2>Où va l’argent</h2>
          <Segments parts={[{ label: 'Reversé aux artistes', value: o.money.seller_net_cents }, { label: 'Commission Kloud', value: o.money.fee_cents, rest: true }]} format={euros} />
          <h2>Sur 30 jours</h2>
          <Segments parts={[{ label: 'Reversé aux artistes', value: o.money_30d.seller_net_cents }, { label: 'Commission Kloud', value: o.money_30d.fee_cents, rest: true }]} format={euros} />
        </section>
      </div>
      <div className="stats six">
        <Stat label="Comptes" value={count(o.counts.users)} note={`${plural(o.counts.artists, 'artiste')} · ${plural(o.counts.users - o.counts.artists, 'auditeur')}`} />
        <Stat label="Titres" value={count(o.counts.tracks)} note={plural(o.counts.albums, 'album')} />
        <Stat label="Achats" value={count(o.counts.purchases)} note={`${plural(o.counts.paid, 'payant')} · ${plural(free, 'gratuit')}`} />
        <Stat label="Transactions" value={count(o.counts.transactions ?? o.counts.paid)} note={`${plural(o.counts.paid, 'payée')}`} />
        <Stat label="Commission Kloud" value={euros(o.money.fee_cents)} note={`${euros(o.money_30d.fee_cents)} sur 30 jours`} />
        <Stat label="Reversé aux artistes" value={euros(o.money.seller_net_cents)} note={`${euros(o.money_30d.seller_net_cents)} sur 30 jours`} />
      </div>
      <section className="bloc" data-rv><h2>Commission par jour · 30 jours</h2><Bars data={o.series} value={(d) => d.fee_cents} label={(d) => shortDate(d.day)} format={euros} color="var(--ambre)" height={80} /></section>
      {st && (
        <section className="bloc" data-rv>
          <h2>Stockage</h2>
          {st.disk_total_bytes > 0 && <Meter value={st.disk_used_bytes} max={st.disk_total_bytes} label="Disque utilisé" format={bytes} />}
          <dl className="periodes">
            {st.disk_total_bytes > 0 && <div><dt>Disque libre</dt><dd>{bytes(st.disk_free_bytes)}</dd><small>sur {bytes(st.disk_total_bytes)}</small></div>}
            <div><dt>Base de données</dt><dd>{bytes(st.mongo_data_size_bytes)}</dd>{st.mongo_storage_size_bytes > 0 && <small>{bytes(st.mongo_storage_size_bytes)} sur disque{st.mongo_index_size_bytes > 0 ? ` · index ${bytes(st.mongo_index_size_bytes)}` : ''}</small>}</div>
            <div><dt>Fichiers déposés</dt><dd>{count(st.gridfs_files_count)}</dd>{st.gridfs_total_bytes > 0 && <small>{bytes(st.gridfs_total_bytes)}</small>}</div>
          </dl>
          {st.local && <p className="aide">Démonstration : les données vivent dans ce navigateur.</p>}
        </section>
      )}
    </>
  );
}

function Audience() {
  const [days, setDays] = useState(30);
  const { data: a } = useApi('/admin/analytics', { days });
  // La fréquentation en direct se relit seule, comme sur l'ancien tableau de bord.
  useEffect(() => {
    const id = setInterval(reload, 25000);
    return () => clearInterval(id);
  }, []);
  if (!a) return <p className="vide">Chargement…</p>;
  const { live, engagement: e, accounts, retention: r, totals: t } = a;
  const daily = [['plays', 'Écoutes', count, 'var(--ambre)'], ['visitors', 'Visites', count, 'var(--os)'], ['likes', 'J’aime', count, 'var(--accent)'], ['follows', 'Abonnements', count, 'var(--accent)'], ['purchases', 'Achats', count, 'var(--accent)'], ['revenue_cents', 'Chiffre', euros, 'var(--accent)'], ['signups', 'Inscriptions', count, 'var(--os)'], ['dwell_sec', 'Temps passé', longTime, 'var(--ambre)']];
  const ranked = (rows, unit) => rows.map((x) => ({ key: x.name, label: x.name, value: x.value, sub: unit }));
  return (
    <>
      <div className="outils">
        <div className="choix">{[7, 30, 90].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} jours</button>)}</div>
        <p className="aide">{a.demo ? 'Démonstration : comptes, écoutes et achats réels de la démo, sessions reconstituées. ' : ''}Mis à jour à {clockTime(a.generated_at)}, relu toutes les 25 secondes.</p>
        <button type="button" className="pill fil" onClick={reload}>Rafraîchir</button>
      </div>

      <div className="stats">
        <Stat label="En direct" value={count(live.visitors)} note={`${plural(live.logged_in, 'connecté')} · ${plural(live.guests, 'invité')}`} />
        <Stat label="Temps moyen" value={longTime(e.avg_session_sec)} note={`médiane ${longTime(e.median_session_sec)}`} />
        <Stat label="Comptes" value={count(accounts.users)} note={`${plural(accounts.artists, 'artiste')} · ${plural(accounts.admins, 'admin')}`} />
        <Stat label="Rétention achat" value={rate(r.signup_to_buy_pct)} note={`${plural(r.unique_buyers, 'acheteur')} sur ${plural(accounts.users, 'compte')}`} />
      </div>

      <div className="deux-col large">
        <section className="bloc" data-rv>
          <h2>Sur le site maintenant</h2>
          <Ranked rows={ranked(live.by_path)} format={(v) => plural(v, 'visiteur')} empty="Personne sur le site en ce moment." />
        </section>
        <section className="bloc" data-rv>
          <h2>D’où, en ce moment</h2>
          <Ranked rows={ranked(live.by_region)} format={(v) => plural(v, 'visiteur')} empty="Aucune session en cours." />
        </section>
      </div>

      <div className="stats six">
        <Stat label="Écoutes" value={count(t.plays)} note={`${count(r.guest_plays)} sans compte`} />
        <Stat label="J’aime" value={count(t.likes)} />
        <Stat label="Abonnements" value={count(t.follows)} />
        <Stat label="Achats" value={count(t.purchases)} />
        <Stat label="Chiffre de la période" value={euros(t.revenue_cents)} />
        <Stat label="Sessions" value={count(e.sessions)} note={`${plural(e.guest_sessions, 'invitée')}`} />
      </div>

      <section className="bloc" data-rv>
        <h2>Activité quotidienne · {days} jours</h2>
        <div className="mosaique">
          {daily.map(([key, label, format, color]) => (
            <div key={key}><h3>{label} <b>{format(t[key] ?? 0)}</b></h3><Bars data={a.series} value={(d) => d[key] || 0} label={(d) => shortDate(d.day)} format={format} color={color} height={70} /></div>
          ))}
        </div>
      </section>

      <div className="deux-col large">
        <section className="bloc" data-rv><h2>Heures d’activité</h2><Bars data={a.hours} value={(d) => d.visits} label={(d) => d.label} format={(v) => plural(v, 'visite')} color="var(--ambre)" height={110} /><p className="aide">Heure locale des visites, de 0 h à 23 h.</p></section>
        <section className="bloc" data-rv><h2>Jours de la semaine</h2><Bars data={a.weekdays} value={(d) => d.plays} label={(d) => d.label} format={(v) => plural(v, 'écoute')} height={110} /><p className="aide">Écoutes par jour, du lundi au dimanche.</p></section>
      </div>

      <div className="deux-col large">
        <section className="bloc" data-rv>
          <h2>Du compte à l’achat</h2>
          <Funnel steps={a.funnel} format={count} of="des comptes" />
        </section>
        <section className="bloc" data-rv>
          <h2>Rétention</h2>
          <dl className="periodes grille-4">
            <div><dt>Écoute → j’aime</dt><dd>{rate(r.play_to_like_pct)}</dd></div>
            <div><dt>Écoute → abonnement</dt><dd>{rate(r.play_to_follow_pct)}</dd></div>
            <div><dt>Écoute → achat</dt><dd>{rate(r.play_to_buy_pct)}</dd></div>
            <div><dt>J’aime → achat</dt><dd>{rate(r.like_to_buy_pct)}</dd></div>
            <div><dt>Inscription → achat</dt><dd>{rate(r.signup_to_buy_pct)}</dd></div>
            <div><dt>Rachètent</dt><dd>{rate(r.repeat_buyer_pct)}</dd><small>{plural(r.repeat_buyers, 'acheteur')}</small></div>
            <div><dt>Délai avant achat</dt><dd>{r.avg_days_to_purchase != null ? `${String(r.avg_days_to_purchase).replace('.', ',')} j` : '—'}</dd><small>après l’inscription</small></div>
            <div><dt>Auditeurs uniques</dt><dd>{count(r.unique_listeners)}</dd></div>
          </dl>
        </section>
      </div>

      <div className="deux-col large">
        <section className="bloc" data-rv>
          <h2>Sessions</h2>
          <Segments parts={[{ label: 'Connectées', value: e.logged_in_sessions }, { label: 'Invitées', value: e.guest_sessions, rest: true }]} format={count} />
          <p className="aide">{longTime(e.total_dwell_sec)} passées sur le site au total.</p>
        </section>
        <section className="bloc" data-rv>
          <h2>Comptes</h2>
          <Segments parts={[{ label: 'Auditeurs', value: accounts.listeners }, { label: 'Artistes', value: accounts.artists }]} format={count} />
          <p className="aide">{plural(t.signups, 'inscription')} sur la période.</p>
        </section>
      </div>

      <div className="deux-col large">
        <section className="bloc" data-rv><h2>Régions</h2><Ranked rows={ranked(a.regions)} format={(v) => plural(v, 'session')} /></section>
        <section className="bloc" data-rv><h2>Langues</h2><Ranked rows={ranked(a.locales)} format={(v) => plural(v, 'session')} /></section>
      </div>

      <section className="bloc" data-rv>
        <h2>Titres les plus écoutés</h2>
        <Ranked rows={a.top_tracks.map((x) => ({ key: x.track_id, label: x.title, sub: x.artist_name, value: x.plays, to: `/track/${x.track_id}` }))} format={(v) => plural(v, 'écoute')} />
      </section>

      <section className="bloc" data-rv>
        <h2>Dernières visites</h2>
        <SortTable
          rowKey={(v) => `${v.when}${v.path}${v.region}`}
          rows={a.recent_visitors}
          initial={['when', -1]}
          columns={[
            { key: 'when', label: 'Quand', value: (v) => +new Date(v.when || 0), render: (v) => <span className="mono">{v.when ? fullDate(v.when) : '—'}</span> },
            { key: 'region', label: 'Où', value: (v) => v.region },
            { key: 'path', label: 'Page', value: (v) => v.path, render: (v) => <span className="mono">{v.path}</span> },
            { key: 'dwell', label: 'Durée', num: true, bar: true, value: (v) => v.dwell_sec, render: (v) => longTime(v.dwell_sec) },
            { key: 'who', label: 'Compte', value: (v) => (v.logged_in ? 'Connecté' : 'Invité') },
          ]}
          empty="Aucune visite enregistrée."
        />
      </section>
    </>
  );
}

const local = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
function ContestForm({ contest, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ title: contest?.title || 'Course aux revenus', subtitle: contest?.subtitle || '', prize_label: contest?.prize_label || '', starts_at: local(contest?.starts_at || Date.now()), ends_at: local(contest?.ends_at || Date.now() + 14 * 864e5), is_published: contest?.is_published || false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = (e) => {
    e.preventDefault();
    const body = { ...f, starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString() };
    (contest ? api.patch(`/admin/contests/${contest.contest_id}`, body) : api.post('/admin/contests', body)).then(() => (toast.ok('Concours enregistré'), onClose())).catch(toast.fail);
  };
  return (
    <Modal title={contest ? 'Modifier le concours' : 'Nouveau concours'} onClose={onClose}>
      <form className="formulaire" onSubmit={submit}>
        <label className="champ-bloc" htmlFor="cf-title"><span>Titre</span><input className="saisie" id="cf-title" value={f.title} onChange={set('title')} required maxLength={120} /></label>
        <label className="champ-bloc" htmlFor="cf-sub"><span>Sous-titre</span><textarea className="saisie" id="cf-sub" rows={2} value={f.subtitle} onChange={set('subtitle')} maxLength={400} /></label>
        <label className="champ-bloc" htmlFor="cf-prize"><span>À gagner</span><input className="saisie" id="cf-prize" value={f.prize_label} onChange={set('prize_label')} maxLength={120} /></label>
        <div className="deux-col">
          <label className="champ-bloc" htmlFor="cf-start"><span>Début</span><input className="saisie" id="cf-start" type="datetime-local" value={f.starts_at} onChange={set('starts_at')} required /></label>
          <label className="champ-bloc" htmlFor="cf-end"><span>Fin</span><input className="saisie" id="cf-end" type="datetime-local" value={f.ends_at} onChange={set('ends_at')} required /></label>
        </div>
        <label className="case"><input type="checkbox" checked={f.is_published} onChange={set('is_published')} /> Publié (visible sur le site)</label>
        <button type="submit" className="pill plein large">Enregistrer</button>
      </form>
    </Modal>
  );
}
function FanForm({ contest, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({
    title: contest?.title || 'La tombola des fans',
    prize_label: contest?.prize_label || 'PS5 + GTA VI',
    prize_detail: contest?.prize_detail || '',
    euros_per_ticket: ((contest?.cents_per_ticket || 100) / 100).toFixed(2),
    free_entry: contest ? contest.free_entry : true,
    starts_at: local(contest?.starts_at || Date.now()),
    ends_at: local(contest?.ends_at || Date.now() + 21 * 864e5),
    is_published: contest?.is_published || false,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = (e) => {
    e.preventDefault();
    const { euros_per_ticket: unit, ...rest } = f;
    const body = { ...rest, cents_per_ticket: toCents(unit), starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString() };
    (contest ? api.patch(`/admin/fan-contests/${contest.fan_contest_id}`, body) : api.post('/admin/fan-contests', body)).then(() => (toast.ok('Concours fans enregistré'), onClose())).catch(toast.fail);
  };
  return (
    <Modal title={contest ? 'Modifier le concours fans' : 'Nouveau concours fans'} onClose={onClose}>
      <form className="formulaire" onSubmit={submit}>
        <label className="champ-bloc" htmlFor="ff-title"><span>Titre</span><input className="saisie" id="ff-title" value={f.title} onChange={set('title')} required maxLength={120} /></label>
        <label className="champ-bloc" htmlFor="ff-prize"><span>Lot</span><input className="saisie" id="ff-prize" value={f.prize_label} onChange={set('prize_label')} required maxLength={120} /></label>
        <label className="champ-bloc" htmlFor="ff-detail"><span>Détail du lot</span><textarea className="saisie" id="ff-detail" rows={2} value={f.prize_detail} onChange={set('prize_detail')} maxLength={400} /></label>
        <label className="champ-bloc" htmlFor="ff-unit"><span>Montant pour un ticket (€)</span><input className="saisie" id="ff-unit" inputMode="decimal" value={f.euros_per_ticket} onChange={set('euros_per_ticket')} required /></label>
        <div className="deux-col">
          <label className="champ-bloc" htmlFor="ff-start"><span>Début</span><input className="saisie" id="ff-start" type="datetime-local" value={f.starts_at} onChange={set('starts_at')} required /></label>
          <label className="champ-bloc" htmlFor="ff-end"><span>Fin et tirage</span><input className="saisie" id="ff-end" type="datetime-local" value={f.ends_at} onChange={set('ends_at')} required /></label>
        </div>
        <label className="case"><input type="checkbox" checked={f.free_entry} onChange={set('free_entry')} /> Participation sans achat (un ticket gratuit par compte)</label>
        <label className="case"><input type="checkbox" checked={f.is_published} onChange={set('is_published')} /> Publié (visible sur le site)</label>
        <button type="submit" className="pill plein large">Enregistrer</button>
      </form>
    </Modal>
  );
}
/** Concours fans : la tombola. Le tirage se fait ici, une seule fois, pondéré par les tickets. */
function FanContests() {
  const toast = useToast();
  const { data } = useApi('/admin/fan-contests');
  const [edit, setEdit] = useState(undefined);
  const draw = (c) =>
    window.confirm(`Tirer au sort le gagnant de « ${c.title} » parmi ${count(c.total_tickets)} tickets ? Le tirage est définitif.`) &&
    api.post(`/admin/fan-contests/${c.fan_contest_id}/draw`).then((r) => toast.ok(`Gagnant : ${r.winner.name}`)).catch(toast.fail);
  return (
    <section className="bloc">
      <div className="ligne entre"><h2>Concours fans</h2><button type="button" className="pill accent" onClick={() => setEdit(null)}>Nouveau concours fans</button></div>
      <p className="aide">Chaque euro payé pendant le concours donne un ticket. Le gagnant est tiré au sort, pondéré par les tickets, et prévenu par notification.</p>
      <ul className="gestion">
        {(data || []).map((c) => (
          <li key={c.fan_contest_id}>
            <div className="piste-txt">
              <b>{c.title} · {c.prize_label}</b>
              <span className="qui">{shortDate(c.starts_at)} → {shortDate(c.ends_at)} · {count(c.participants)} participant{c.participants > 1 ? 's' : ''} · {count(c.total_tickets)} ticket{c.total_tickets > 1 ? 's' : ''}{c.winner ? ` · gagnant : ${c.winner.name} (${c.winner.tickets} tickets)` : ''}</span>
            </div>
            <span className={`etat ${c.is_published ? 'published' : 'draft'}`}>{c.winner ? 'Tiré' : c.is_published ? PHASE[c.phase] : 'Brouillon'}</span>
            <div className="ligne">
              {!c.winner && c.total_tickets > 0 && <button type="button" className="pill fil petit" onClick={() => draw(c)}>Tirer au sort</button>}
              <button type="button" className="pill fil petit" onClick={() => setEdit(c)}>Modifier</button>
              <button type="button" className="rond" onClick={() => window.confirm(`Supprimer « ${c.title} » et ses tickets ?`) && api.del(`/admin/fan-contests/${c.fan_contest_id}`).then(() => toast.ok('Concours supprimé')).catch(toast.fail)} aria-label={`Supprimer ${c.title}`}><TrashIcon /></button>
            </div>
          </li>
        ))}
        {data?.length === 0 && <li className="vide">Aucun concours fans.</li>}
      </ul>
      {edit !== undefined && <FanForm contest={edit} onClose={() => setEdit(undefined)} />}
    </section>
  );
}
function Contests() {
  const toast = useToast();
  const { data } = useApi('/admin/contests');
  const [edit, setEdit] = useState(undefined);
  return (
    <>
      <section className="bloc">
      <div className="ligne entre"><h2>Concours artistes</h2><button type="button" className="pill accent" onClick={() => setEdit(null)}>Nouveau concours</button></div>
      <p className="aide">La course aux revenus : la page n’est visible que pendant un concours publié en cours.</p>
      <ul className="gestion">
        {(data || []).map((c) => (
          <li key={c.contest_id}>
            <div className="piste-txt"><b>{c.title}</b><span className="qui">{shortDate(c.starts_at)} → {shortDate(c.ends_at)}{c.prize_label ? ` · ${c.prize_label}` : ''}</span></div>
            <span className={`etat ${c.is_published ? 'published' : 'draft'}`}>{c.is_published ? PHASE[c.phase] : 'Brouillon'}</span>
            <div className="ligne">
              <button type="button" className="pill fil petit" onClick={() => setEdit(c)}>Modifier</button>
              <button type="button" className="rond" onClick={() => api.del(`/admin/contests/${c.contest_id}`).then(() => toast.ok('Concours supprimé')).catch(toast.fail)} aria-label={`Supprimer ${c.title}`}><TrashIcon /></button>
            </div>
          </li>
        ))}
        {data?.length === 0 && <li className="vide">Aucun concours.</li>}
      </ul>
      {edit !== undefined && <ContestForm contest={edit} onClose={() => setEdit(undefined)} />}
      </section>
      <FanContests />
    </>
  );
}

const MODES = [['gratuit', 'Gratuit'], ['fixe', 'Prix fixe'], ['libre', 'Prix libre'], ['libre-min', 'Prix libre avec minimum']];

/** Correction d'un titre ou d'un album par l'équipe : nom, statut, prix. */
function ItemForm({ item, kind, onClose }) {
  const toast = useToast();
  const album = kind === 'albums';
  const [f, setF] = useState({ title: item.title, status: item.status || 'draft', mode: priceMode(item), amount: (((item.is_free_price ? item.min_price : item.price) || 100) / 100).toFixed(2) });
  const submit = (e) => {
    e.preventDefault();
    const price = f.mode === 'fixe' ? toCents(f.amount) : 0;
    const body = album ? { title: f.title, status: f.status, price } : { title: f.title, status: f.status, price, is_free_price: f.mode.startsWith('libre'), min_price: f.mode === 'libre-min' ? toCents(f.amount) : null };
    api.patch(`/admin/${kind}/${album ? item.album_id : item.track_id}`, body).then(() => (toast.ok('Modifié'), onClose())).catch(toast.fail);
  };
  return (
    <Modal title={album ? 'Corriger l’album' : 'Corriger le titre'} onClose={onClose}>
      <form className="formulaire" onSubmit={submit}>
        <p className="aide">{item.artist_name} · <span className="mono">{album ? item.album_id : item.track_id}</span></p>
        <label className="champ-bloc" htmlFor="if-title"><span>Titre</span><input className="saisie" id="if-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required maxLength={120} /></label>
        <div className="deux-col">
          <label className="champ-bloc" htmlFor="if-status"><span>Statut</span><select className="saisie" id="if-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="draft">Brouillon</option><option value="published">Publié</option></select></label>
          <label className="champ-bloc" htmlFor="if-mode"><span>Prix</span><select className="saisie" id="if-mode" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{(album ? MODES.slice(0, 2) : MODES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
        {(f.mode === 'fixe' || f.mode === 'libre-min') && <label className="champ-bloc" htmlFor="if-amount"><span>{f.mode === 'fixe' ? 'Montant (€)' : 'Minimum (€)'}</span><input className="saisie" id="if-amount" type="number" inputMode="decimal" min="0.5" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></label>}
        <button type="submit" className="pill plein large">Enregistrer</button>
      </form>
    </Modal>
  );
}

function Catalogue({ kind }) {
  const toast = useToast();
  const album = kind === 'albums';
  const [q, setQ] = useState('');
  const [show, setShow] = useState('tous');
  const [edit, setEdit] = useState(null);
  const { data } = useApi(`/admin/${kind}`, { q, limit: 300 });
  const idOf = (x) => (album ? x.album_id : x.track_id);
  const all = data || [];
  const rows = all.filter((x) => show === 'tous' || (show === 'published') === (x.status === 'published'));
  const patch = (x, body) => api.patch(`/admin/${kind}/${idOf(x)}`, body).then(() => toast.ok('Modifié')).catch(toast.fail);
  const remove = (x) => window.confirm(`Supprimer « ${x.title} » de ${x.artist_name} ? Les acheteurs le gardent.`) && api.del(`/admin/${kind}/${idOf(x)}`).then(() => toast.ok('Supprimé')).catch(toast.fail);
  const exportCsv = () => csv(`kloud-${kind}-${new Date().toISOString().slice(0, 10)}.csv`, [['id', 'titre', 'artiste', 'statut', 'prix_centimes', 'prix_libre', 'minimum_centimes', 'ecoutes', 'jaime', 'cree_le'], ...rows.map((x) => [idOf(x), x.title, x.artist_name, x.status, x.price, x.is_free_price, x.min_price ?? '', x.play_count ?? '', x.likes_count ?? '', x.created_at ?? ''])]);
  const published = all.filter((x) => x.status === 'published').length;
  const priced = all.filter((x) => priceMode(x) === 'fixe');
  return (
    <>
      <div className="stats">
        <Stat label={album ? 'Albums' : 'Titres'} value={count(all.length)} note={`${plural(published, 'publié')} · ${plural(all.length - published, 'brouillon')}`} />
        <Stat label="Artistes" value={count(new Set(all.map((x) => x.artist_id)).size)} />
        <Stat label="Écoutes" value={count(all.reduce((n, x) => n + (Number(x.play_count) || 0), 0))} note={`${count(all.reduce((n, x) => n + (Number(x.likes_count) || 0), 0))} j’aime`} />
        <Stat label="Prix fixe moyen" value={euros(priced.length ? Math.round(priced.reduce((n, x) => n + Number(x.price), 0) / priced.length) : 0)} note={`${plural(all.length - priced.length, 'gratuit ou libre', 'gratuits ou libres')}`} />
      </div>
      <div className="outils">
        <div className="choix">{[['tous', 'Tous'], ['published', 'Publiés'], ['draft', 'Brouillons']].map(([id, label]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>)}</div>
        <input className="saisie" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Identifiant, titre, artiste, statut" aria-label="Rechercher" />
        <button type="button" className="pill fil" onClick={exportCsv}>Exporter en CSV</button>
      </div>
      <SortTable
        rowKey={idOf}
        rows={rows}
        initial={['date', -1]}
        empty="Rien ne correspond."
        columns={[
          { key: 'title', label: album ? 'Album' : 'Titre', value: (x) => x.title, render: (x) => <span className="cellule"><Cover item={x} width="36" height="36" /><span><Link to={`/${album ? 'album' : 'track'}/${idOf(x)}`}>{x.title}</Link><small className="mono">{idOf(x)}</small></span></span> },
          { key: 'artist', label: 'Artiste', value: (x) => x.artist_name || '', render: (x) => <Link to={`/artist/${x.artist_id}`}>{x.artist_name}</Link> },
          { key: 'price', label: 'Prix', num: true, value: (x) => (x.is_free_price ? Number(x.min_price) || 0 : Number(x.price) || 0), render: (x) => priceLabel(x) },
          { key: 'plays', label: 'Écoutes', num: true, bar: true, value: (x) => Number(x.play_count) || 0, render: (x) => count(x.play_count) },
          { key: 'likes', label: 'J’aime', num: true, value: (x) => Number(x.likes_count) || 0 },
          { key: 'date', label: 'Créé le', num: true, value: (x) => +new Date(x.created_at || 0), render: (x) => (x.created_at ? shortDate(x.created_at) : '—') },
          { key: 'status', label: 'Statut', value: (x) => x.status || '', render: (x) => <span className={`etat ${x.status}`}>{x.status === 'published' ? 'Publié' : 'Brouillon'}</span> },
          { key: 'actions', label: 'Actions', value: () => 0, render: (x) => (
            <span className="ligne actions">
              <button type="button" className="pill fil petit" onClick={() => patch(x, { status: x.status === 'published' ? 'draft' : 'published' })}>{x.status === 'published' ? 'Dépublier' : 'Publier'}</button>
              <button type="button" className="pill fil petit" onClick={() => setEdit(x)}>Corriger</button>
              <button type="button" className="rond" onClick={() => remove(x)} aria-label={`Supprimer ${x.title}`}><TrashIcon /></button>
            </span>
          ) },
        ]}
      />
      {edit && <ItemForm item={edit} kind={kind} onClose={() => setEdit(null)} />}
    </>
  );
}

function Transactions() {
  const { data } = useApi('/admin/payment-transactions', { limit: 200 });
  const rows = data || [];
  const paid = rows.filter((p) => p.status === 'paid');
  const sum = (key) => paid.reduce((n, p) => n + (Number(p[key]) || 0), 0);
  const sellers = [...paid.reduce((m, p) => m.set(p.seller_name || '—', (m.get(p.seller_name || '—') || 0) + (Number(p.seller_net_cents) || 0)), new Map())].map(([name, value]) => ({ key: name, label: name, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  const exportCsv = () => csv(`kloud-transactions-${new Date().toISOString().slice(0, 10)}.csv`, [['id', 'date', 'acheteur', 'contenu', 'artiste', 'montant_centimes', 'commission_centimes', 'net_artiste_centimes', 'statut'], ...rows.map((p) => [p.txn_id, p.created_at, p.buyer_name, p.item_title, p.seller_name, p.amount_cents, p.platform_fee_cents, p.seller_net_cents, p.status])]);
  return (
    <>
      <div className="stats">
        <Stat label="Transactions" value={count(rows.length)} note={`${plural(paid.length, 'payée')} · ${plural(rows.length - paid.length, 'en attente ou abandonnée', 'en attente ou abandonnées')}`} />
        <Stat label="Volume payé" value={euros(sum('amount_cents'))} note={`panier moyen ${euros(paid.length ? Math.round(sum('amount_cents') / paid.length) : 0)}`} />
        <Stat label="Commission" value={euros(sum('platform_fee_cents'))} />
        <Stat label="Net artistes" value={euros(sum('seller_net_cents'))} />
      </div>
      {sellers.length > 0 && <section className="bloc" data-rv><h2>Artistes qui encaissent le plus</h2><Ranked rows={sellers} format={euros} /></section>}
      <div className="outils"><p className="aide">Les 200 dernières transactions. Aucun numéro de carte ni IBAN n’est stocké ici.</p><button type="button" className="pill fil" onClick={exportCsv}>Exporter en CSV</button></div>
      <SortTable
        rowKey={(p) => p.txn_id}
        rows={rows}
        initial={['date', -1]}
        empty="Aucune transaction."
        columns={[
          { key: 'date', label: 'Date', value: (p) => +new Date(p.created_at || 0), render: (p) => <span className="mono">{fullDate(p.created_at)}</span> },
          { key: 'buyer', label: 'Acheteur', value: (p) => p.buyer_name || '' },
          { key: 'item', label: 'Contenu', value: (p) => p.item_title || '', render: (p) => <>{p.item_title}<small>{p.seller_name}</small></> },
          { key: 'amount', label: 'Montant', num: true, bar: true, value: (p) => Number(p.amount_cents) || 0, render: (p) => euros(p.amount_cents) },
          { key: 'fee', label: 'Commission', num: true, value: (p) => Number(p.platform_fee_cents) || 0, render: (p) => euros(p.platform_fee_cents) },
          { key: 'net', label: 'Net artiste', num: true, value: (p) => Number(p.seller_net_cents) || 0, render: (p) => euros(p.seller_net_cents) },
          { key: 'status', label: 'Statut', value: (p) => p.status || '', render: (p) => <span className={`etat ${p.status === 'paid' ? 'published' : ''}`}>{p.status === 'paid' ? 'Payée' : p.status || '—'}</span> },
        ]}
      />
    </>
  );
}
function Feedback() {
  const { data } = useApi('/admin/feedback');
  return (
    <ul className="retours">
      {(data || []).map((f) => (
        <li key={f.feedback_id} className="bloc">
          <p className="mono">{f.user_name} · {fullDate(f.created_at)}</p>
          <h2>{f.title}</h2>
          <p>{f.description}</p>
          {f.image && <img src={f.image} alt="Capture jointe" />}
        </li>
      ))}
      {data?.length === 0 && <li className="vide">Aucun retour.</li>}
    </ul>
  );
}
function Logs() {
  const { data } = useApi('/admin/logs', { limit: 200 });
  const [type, setType] = useState('');
  const rows = data || [];
  const types = [...rows.reduce((m, l) => m.set(l.type, (m.get(l.type) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const shown = type ? rows.filter((l) => l.type === type) : rows;
  return (
    <>
      <div className="outils">
        <div className="choix">
          <button type="button" aria-pressed={!type} onClick={() => setType('')}>Tout · {rows.length}</button>
          {types.map(([t, n]) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(type === t ? '' : t)}>{t} · {n}</button>)}
        </div>
      </div>
      <ul className="mouvements">
        {shown.map((l) => <li key={l.log_id}><span>{l.detail}</span><span className="mono">{fullDate(l.created_at)}</span><b className="mono">{l.type}</b></li>)}
        {data && shown.length === 0 && <li className="vide">Aucun événement.</li>}
      </ul>
    </>
  );
}

export default function Admin() {
  usePage('Admin');
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'apercu';
  return (
    <main className="page wrap">
      <header className="page-tete">
        <span className="mono">Équipe</span>
        <h1>Admin</h1>
      </header>
      <div className="filtres"><Tabs tabs={TABS} value={tab} onChange={(id) => setParams(id === 'apercu' ? {} : { tab: id }, { replace: true })} /></div>
      <div className="blocs">
        {tab === 'apercu' && <Overview />}
        {tab === 'audience' && <Audience />}
        {tab === 'concours' && <Contests />}
        {tab === 'titres' && <Catalogue kind="tracks" />}
        {tab === 'albums' && <Catalogue kind="albums" />}
        {tab === 'transactions' && <Transactions />}
        {tab === 'retours' && <Feedback />}
        {tab === 'journal' && <Logs />}
      </div>
    </main>
  );
}
