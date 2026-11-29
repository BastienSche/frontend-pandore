/**
 * Ajouter un titre ou un album : un parcours en étapes, un champ à la fois, les fichiers glissés-déposés.
 *
 * - On ne peut enregistrer qu'à la dernière étape (« Vérifier ») : chaque étape demande ce qui lui manque
 *   avant de laisser passer à la suivante.
 * - Si l'on quitte en cours de route (croix, Échap, changement de page), ce qui a été saisi est gardé en
 *   brouillon : il se retrouve dans la liste, avec l'étiquette « Brouillon », et se reprend avec « Modifier ».
 * - En modification d'un titre ou d'un album existant, toutes les étapes sont ouvertes et l'on enregistre quand on veut.
 */
import { useEffect, useRef, useState } from 'react';
import { REAL, api, mediaUrl } from '../lib/api.js';
import { clock, euros, toCents } from '../lib/format.js';
import { useToast } from '../state/toast.jsx';
import Cover from './Cover.jsx';
import { Extract } from './Charts.jsx';
import { PauseIcon, PlayIcon, TrashIcon, UpIcon } from './Icons.jsx';
import Modal from './Modal.jsx';
import GenrePicker from './GenrePicker.jsx';

export const MODES = [
  ['gratuit', 'Gratuit', 'S’ajoute aux bibliothèques sans paiement.'],
  ['fixe', 'Prix fixe', 'Tu choisis le montant.'],
  ['libre', 'Prix libre', 'Chacun donne ce qu’il veut, même rien.'],
  ['libre-min', 'Prix libre avec minimum', 'Chacun donne ce qu’il veut, au-dessus d’un minimum.'],
];
const AUDIO_MAX = 200 * 1024 * 1024;
const IMAGE_MAX = 8 * 1024 * 1024;

/** Les quatre cas de prix, traduits dans les champs de l'API (centimes). */
export const pricing = (mode, amount) => ({ price: mode === 'fixe' ? toCents(amount) : 0, is_free_price: mode.startsWith('libre'), min_price: mode === 'libre-min' ? toCents(amount) : null });
export const priceModeOf = (item) => (item?.is_free_price ? (Number(item.min_price) > 0 ? 'libre-min' : 'libre') : Number(item?.price) > 0 ? 'fixe' : 'gratuit');
const amountOf = (item, fallback) => (((item?.is_free_price ? item?.min_price : item?.price) || fallback) / 100).toFixed(2);
export const seconds = (file) =>
  new Promise((resolve) => {
    const a = new Audio(URL.createObjectURL(file));
    a.onloadedmetadata = () => resolve(Math.round(a.duration) || null);
    a.onerror = () => resolve(null);
  });
const size = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo` : `${Math.round(n / 1024)} Ko`);
const nameOf = (file) => file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- zone de dépôt ---------- */

/**
 * Glisser-déposer un fichier, ou cliquer pour le choisir. `kind` : 'audio' ou 'image'.
 * Refuse ce qui n'est pas du bon type ou dépasse la taille permise, et le dit.
 */
export function Drop({ kind, multiple = false, onFiles, title, hint, children, compact = false }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const take = (list) => {
    const files = [...(list || [])];
    const good = files.filter((f) => f.type.startsWith(`${kind}/`) && f.size <= (kind === 'audio' ? AUDIO_MAX : IMAGE_MAX));
    const bad = files.length - good.length;
    setError(bad ? `${bad > 1 ? `${bad} fichiers ignorés` : 'Fichier ignoré'} : ${kind === 'audio' ? 'un son (MP3, WAV, FLAC…), 200 Mo maximum' : 'une image (JPG, PNG…), 8 Mo maximum'}.` : '');
    if (good.length) onFiles(multiple ? good : [good[0]]);
  };
  return (
    <div
      className={`depot ${over ? 'survol' : ''} ${compact ? 'compact' : ''}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragEnter={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      {children}
      <button type="button" className="depot-zone" onClick={() => input.current?.click()}>
        <b>{title}</b>
        <span>{over ? 'Lâche ici' : hint}</span>
      </button>
      <input ref={input} type="file" hidden accept={kind === 'audio' ? 'audio/*' : 'image/*'} multiple={multiple} onChange={(e) => (take(e.target.files), (e.target.value = ''))} />
      {error && <p className="alerte">{error}</p>}
    </div>
  );
}

/** Aperçu d'un son choisi : nom, poids, durée, écoute. */
function AudioCard({ file, url, label, onRemove }) {
  const [duration, setDuration] = useState(null);
  const [on, setOn] = useState(false);
  const audio = useRef(null);
  useEffect(() => {
    if (file) seconds(file).then(setDuration);
  }, [file]);
  useEffect(() => () => audio.current?.pause(), []);
  const toggle = () => {
    if (!audio.current) {
      audio.current = new Audio(file ? URL.createObjectURL(file) : url);
      audio.current.onended = () => setOn(false);
    }
    if (on) audio.current.pause();
    else audio.current.play().catch(() => {});
    setOn(!on);
  };
  return (
    <div className="fichier">
      <button type="button" className="jouer mini" onClick={toggle} aria-label={on ? 'Pause' : 'Écouter'}>{on ? <PauseIcon /> : <PlayIcon />}</button>
      <span><b>{file ? file.name : label}</b><small>{[file && size(file.size), duration && clock(duration)].filter(Boolean).join(' · ') || 'Fichier actuel'}</small></span>
      {onRemove && <button type="button" className="rond" onClick={onRemove} aria-label="Retirer ce son"><TrashIcon /></button>}
    </div>
  );
}

/* ---------- briques communes ---------- */

const Field = ({ id, label, hint, children }) => (
  <label className="champ-bloc" htmlFor={id}>
    <span>{label}</span>
    {children}
    {hint && <small className="aide">{hint}</small>}
  </label>
);

/**
 * Le prix, en deux temps : payant ou gratuit. Payant : un montant, et un interrupteur « Prix libre »
 * (les fans peuvent donner plus) ; en prix libre, on garde ce montant comme minimum, ou on l'enlève.
 * Les quatre cas de l'API (fixe, libre, libre avec minimum, gratuit) restent les mêmes.
 */
function PriceStep({ mode, amount, onMode, onAmount, what = 'le titre' }) {
  const paid = mode !== 'gratuit';
  const libre = mode === 'libre' || mode === 'libre-min';
  const withAmount = mode === 'fixe' || mode === 'libre-min';
  const c = withAmount ? toCents(amount) : 0;
  const fee = Math.round(c * 0.05);
  return (
    <>
      <div className="cartes-prix" role="radiogroup" aria-label="Payant ou gratuit">
        <button type="button" role="radio" aria-checked={paid} onClick={() => !paid && onMode('fixe')}>
          <b>Payant</b>
          <span>Tu fixes ton prix, ou tu laisses chacun choisir.</span>
        </button>
        <button type="button" role="radio" aria-checked={!paid} onClick={() => onMode('gratuit')}>
          <b>Gratuit</b>
          <span>{what[0].toUpperCase() + what.slice(1)} s’ajoute aux bibliothèques sans paiement.</span>
        </button>
      </div>
      {paid && (
        <div className="prix-panneau">
          {withAmount && (
            <Field id="prix-montant" label={libre ? 'Minimum' : 'Prix'}>
              <span className="champ-unite"><input className="saisie" id="prix-montant" type="number" inputMode="decimal" min="0.5" step="0.01" value={amount} onChange={(e) => onAmount(e.target.value)} /><i>€</i></span>
            </Field>
          )}
          <label className="interrupteur">
            <input type="checkbox" role="switch" checked={libre} onChange={(e) => onMode(e.target.checked ? 'libre-min' : 'fixe')} />
            <span><b>Prix libre</b><small>Les fans peuvent payer plus pour te soutenir.</small></span>
          </label>
          {libre && (
            <label className="interrupteur sous">
              <input type="checkbox" role="switch" checked={mode === 'libre-min'} onChange={(e) => onMode(e.target.checked ? 'libre-min' : 'libre')} />
              <span><b>Garder un minimum</b><small>Sans minimum, chacun donne ce qu’il veut, même rien.</small></span>
            </label>
          )}
        </div>
      )}
      <p className="aide">
        {c > 0 ? <>Sur {euros(c)}{libre ? ' (le minimum)' : ''}, tu reçois <b>{euros(c - fee)}</b>. Kloud prélève {euros(fee)}.</> : mode === 'libre' ? <>Sur chaque paiement, 95 % te reviennent.</> : <>Gratuit : rien à payer, {what} s’ajoute aux bibliothèques.</>}
      </p>
    </>
  );
}

/** Le libellé du prix choisi, pour la vérification. */
const priceText = (mode, amount) => ({ gratuit: 'Gratuit', fixe: `Prix · ${euros(toCents(amount))}`, libre: 'Prix libre, sans minimum', 'libre-min': `Prix libre · minimum ${euros(toCents(amount))}` })[mode];

function Steps({ steps, step, reached, onGo }) {
  return (
    <ol className="etapes">
      {steps.map((label, i) => (
        <li key={label}>
          <button type="button" aria-current={step === i ? 'step' : undefined} disabled={i > reached} onClick={() => onGo(i)}>
            <i>{i < reached && i !== step ? '✓' : i + 1}</i>
            {label}
          </button>
        </li>
      ))}
    </ol>
  );
}

/**
 * Le cadre d'un parcours : étapes, contenu, boutons. `check(step)` renvoie le message qui bloque l'étape,
 * ou rien. `leave` est appelé quand on quitte sans avoir enregistré.
 */
function Wizard({ title, steps, editing, step, setStep, check, busy, children, onSave, onPublish, publishLabel, leave }) {
  const [reached, setReached] = useState(editing ? steps.length - 1 : 0);
  const [problem, setProblem] = useState('');
  const last = step === steps.length - 1;
  const next = () => {
    const issue = check(step);
    setProblem(issue || '');
    if (issue) return;
    setStep(step + 1);
    setReached((r) => Math.max(r, step + 1));
  };
  const go = (i) => {
    // On peut revenir en arrière librement ; aller plus loin suppose que l'étape actuelle est complète.
    if (i > step) {
      const issue = check(step);
      setProblem(issue || '');
      if (issue) return;
    } else setProblem('');
    setStep(i);
  };
  return (
    <Modal title={title} onClose={leave} wide sticky>
      <form className="formulaire parcours" onSubmit={(e) => (e.preventDefault(), last ? (onPublish || onSave)() : next())}>
        <Steps steps={steps} step={step} reached={reached} onGo={go} />
        <div className="parcours-corps" key={step}>{children}</div>
        {problem && <p className="alerte" role="alert">{problem}</p>}
        <div className="parcours-bas">
          <button type="button" className="pill fil" onClick={() => go(step - 1)} disabled={step === 0 || busy}>Précédent</button>
          <div className="ligne">
            {editing && !last && <button type="button" className="pill fil" onClick={onSave} disabled={busy}>Enregistrer</button>}
            {!last && <button type="submit" className="pill plein" disabled={busy}>Suivant</button>}
            {/* À la dernière étape, publier est l'action principale ; le brouillon reste possible, en second. */}
            {last && onPublish && <button type="button" className="txt-lien" onClick={onSave} disabled={busy}>{editing ? 'Enregistrer sans publier' : 'Garder en brouillon'}</button>}
            {last && onPublish && <button type="submit" className="pill accent publier" disabled={busy}>{busy ? 'Enregistrement…' : publishLabel}</button>}
            {last && !onPublish && <button type="submit" className="pill plein" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>}
          </div>
        </div>
        {!editing && <p className="aide parcours-note">Si tu quittes avant la fin, ce que tu as saisi est gardé en brouillon.</p>}
      </form>
    </Modal>
  );
}

/**
 * Quitter : un nouvel élément commencé est gardé en brouillon ; une modification non enregistrée est
 * proposée à l'enregistrement. Branché aussi sur la fermeture du composant (changement de page).
 */
function useLeave({ editing, dirty, saveDraft, saveEdit, onClose }) {
  const done = useRef(false);
  const latest = useRef({});
  latest.current = { editing, dirty, saveDraft, saveEdit };
  const leave = async () => {
    if (done.current) return onClose();
    done.current = true;
    const s = latest.current;
    if (s.dirty && !s.editing) await s.saveDraft();
    else if (s.dirty && s.editing && window.confirm('Enregistrer tes modifications avant de fermer ?')) await s.saveEdit();
    return onClose();
  };
  useEffect(
    () => () => {
      // Changement de page en plein parcours : on garde quand même le brouillon.
      if (!done.current && latest.current.dirty && !latest.current.editing) {
        done.current = true;
        latest.current.saveDraft();
      }
    },
    [],
  );
  return { leave, finish: () => (done.current = true) };
}

/* ---------- titre ---------- */

const TRACK_STEPS = ['Le son', 'Les infos', 'Le prix', 'L’extrait', 'Les crédits', 'Les détails', 'Vérifier'];
const TRACK_REQUIRED = [0, 1, 2, 5]; // étapes qui peuvent bloquer l'enregistrement

export function TrackWizard({ track, albums = [], album = '', onClose }) {
  const toast = useToast();
  const editing = Boolean(track);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [audio, setAudio] = useState(null);
  const [cover, setCover] = useState(null);
  const [demo, setDemo] = useState(false);
  const [duration, setDuration] = useState(track?.duration || 0);
  const [f, setF] = useState({
    title: track?.title || '', genre: track?.genre || '', description: track?.description || '', album_id: track?.album_id || album || '',
    // Un nouveau titre part payant, à 1,50 €.
    mode: track ? priceModeOf(track) : 'fixe', amount: amountOf(track, 150), start: track?.preview_start_time ?? 0, length: track?.preview_duration ?? 15,
    bpm: track?.bpm || '', key: track?.key || '', isrc: track?.isrc || '', release_date: (track?.release_date || '').slice(0, 10),
    mix_version: track?.mix_version || '', availability: track?.availability || '', producer: track?.producer || '', beatmaker: track?.beatmaker || '',
    engineer: track?.mastering?.engineer || '', studio: track?.mastering?.studio || '', details: track?.mastering?.details || '',
    splits: track?.splits?.length ? track.splits.map((s) => ({ party: s.party || '', role: s.role || '', percent: s.percent ?? '' })) : [],
  });
  const [dirty, setDirty] = useState(false);
  const set = (k) => (e) => (setF({ ...f, [k]: e.target.value }), setDirty(true));
  const patch = (p) => (setF({ ...f, ...p }), setDirty(true));
  const hasAudio = Boolean(audio || track?.file_url || demo);
  const shared = f.splits.reduce((n, s) => n + (Number(s.percent) || 0), 0);

  const pickAudio = async ([file]) => {
    setAudio(file);
    setDemo(false);
    setDirty(true);
    const d = await seconds(file);
    setDuration(d || 0);
    // Premier titre déposé : son nom de fichier propose un titre, que l'on peut changer à l'étape suivante.
    setF((v) => ({ ...v, title: v.title || nameOf(file), start: d && d > 60 ? Math.round(d * 0.3) : v.start }));
  };

  const body = () => ({
    title: f.title.trim() || 'Sans titre', genre: f.genre.trim(), description: f.description, album_id: f.album_id || null, ...pricing(f.mode, f.amount),
    preview_start_time: Number(f.start) || 0, preview_duration_sec: Number(f.length) || 15,
    bpm: f.bpm ? Number(f.bpm) : null, key: f.key || null, isrc: f.isrc || null, release_date: f.release_date || null, mix_version: f.mix_version || null, availability: f.availability || null,
    producer: f.producer || null, beatmaker: f.beatmaker || null,
    mastering: f.engineer || f.studio || f.details ? { engineer: f.engineer, studio: f.studio, details: f.details } : null,
    splits: f.splits.filter((s) => s.party.trim()).map((s) => ({ party: s.party.trim(), role: s.role.trim(), percent: Number(s.percent) || 0 })),
  });
  const write = async () => {
    const b = body();
    if (cover) b.cover_url = (await api.post('/upload/cover', { file: cover })).cover_url;
    if (audio) Object.assign(b, await api.post('/upload/audio', { file: audio }), { duration_sec: duration || (await seconds(audio)) });
    const saved = track ? await api.put(`/tracks/${track.track_id}`, b) : await api.post('/tracks', b);
    // Démonstration sans fichier : un son est composé pour ce titre.
    if (!REAL && !audio && demo && !saved.file_url) await api.put(`/tracks/${saved.track_id}`, { file_url: `synth://${saved.track_id}`, preview_url: `synth://${saved.track_id}`, duration_sec: 45 });
    return saved;
  };
  const { leave, finish } = useLeave({
    editing,
    dirty,
    onClose,
    saveDraft: () => write().then(() => toast.ok('Gardé en brouillon : tu le retrouves dans tes titres')).catch(toast.fail),
    saveEdit: () => write().then(() => toast.ok('Titre mis à jour')).catch(toast.fail),
  });
  const save = async (publish = false) => {
    setBusy(true);
    try {
      const saved = await write();
      finish();
      if (publish) await api.put(`/artist/tracks/${saved.track_id}/publish`, { published: true });
      toast.ok(publish ? 'Titre publié' : editing ? 'Titre mis à jour' : 'Titre enregistré en brouillon');
      onClose();
    } catch (err) {
      toast.fail(err);
      setBusy(false);
    }
  };

  const check = (s) => {
    if (s === 0 && !hasAudio) return 'Dépose le fichier audio de ton titre pour continuer.';
    if (s === 1 && !f.title.trim()) return 'Donne un titre à ton morceau.';
    if (s === 1 && !f.genre.trim()) return 'Indique au moins un genre : c’est ce qui le fait apparaître dans les filtres.';
    if (s === 2 && (f.mode === 'fixe' || f.mode === 'libre-min') && toCents(f.amount) < 50) return 'Le montant minimum est de 0,50 €.';
    if (s === 5 && shared > 100) return 'La répartition des revenus dépasse 100 %.';
    return '';
  };
  // Une étape incomplète empêche d'enregistrer : on y retourne directement, avec le message.
  const blocked = () => {
    const at = TRACK_REQUIRED.find((i) => check(i));
    if (at === undefined) return false;
    setStep(at);
    toast.fail(check(at));
    return true;
  };
  const coverUrl = cover ? URL.createObjectURL(cover) : null;

  return (
    <Wizard
      title={editing ? 'Modifier le titre' : 'Ajouter un titre'}
      steps={TRACK_STEPS}
      editing={editing}
      step={step}
      setStep={setStep}
      check={check}
      busy={busy}
      leave={leave}
      onSave={() => blocked() || save(false)}
      onPublish={track?.status === 'published' ? null : () => blocked() || save(true)}
      publishLabel="Enregistrer et publier"
    >
      {step === 0 && (
        <>
          <h3 className="parcours-titre">Ton morceau</h3>
          {audio || track?.file_url ? (
            <AudioCard file={audio} url={mediaUrl(track?.file_url)} label="Fichier actuel" onRemove={audio ? () => (setAudio(null), setDuration(track?.duration || 0)) : null} />
          ) : null}
          <Drop kind="audio" onFiles={pickAudio} title={audio || track?.file_url ? 'Remplacer le son' : 'Glisse ton fichier audio ici'} hint="ou clique pour le choisir · MP3, WAV, FLAC… 200 Mo maximum" compact={Boolean(audio || track?.file_url)} />
          {!REAL && !audio && !track?.file_url && (
            <label className="case"><input type="checkbox" checked={demo} onChange={(e) => (setDemo(e.target.checked), setDirty(true))} /> Pas de fichier sous la main : utiliser un son de démonstration</label>
          )}
          <h3 className="parcours-titre">La pochette <small>facultatif</small></h3>
          <div className="pochette-choix">
            {coverUrl ? <img src={coverUrl} alt="" width="96" height="96" /> : <Cover item={track || { track_id: 'nouveau' }} width="96" height="96" />}
            <Drop kind="image" onFiles={([file]) => (setCover(file), setDirty(true))} title={cover ? 'Changer d’image' : 'Glisse une image carrée'} hint="JPG ou PNG, 8 Mo maximum" compact />
          </div>
          {f.album_id && <p className="aide">Dans un album, c’est la pochette de l’album qui s’affiche.</p>}
        </>
      )}

      {step === 1 && (
        <>
          <Field id="tf-title" label="Titre"><input className="saisie" id="tf-title" value={f.title} onChange={set('title')} maxLength={120} autoFocus /></Field>
          <GenrePicker value={f.genre} onChange={(genre) => setF((v) => ({ ...v, genre }))} />
          {albums.length > 0 && (
            <Field id="tf-album" label="Album">
              <select className="saisie" id="tf-album" value={f.album_id} onChange={set('album_id')}><option value="">Hors album</option>{albums.map((a) => <option key={a.album_id} value={a.album_id}>{a.title}</option>)}</select>
            </Field>
          )}
          <Field id="tf-desc" label="Description" hint="Facultatif"><textarea className="saisie" id="tf-desc" rows={3} value={f.description} onChange={set('description')} maxLength={2000} /></Field>
        </>
      )}

      {step === 2 && <PriceStep mode={f.mode} amount={f.amount} onMode={(mode) => patch({ mode })} onAmount={(amount) => patch({ amount })} />}

      {step === 3 && <ExtractStep file={audio} url={!audio && track?.file_url ? mediaUrl(track.file_url) : null} duration={duration} start={Number(f.start) || 0} length={Number(f.length) || 15} onChange={(p) => patch(p)} />}

      {step === 4 && (
        <>
          <p className="aide">Tout est facultatif. Ces crédits s’affichent sur la fiche du titre.</p>
          <div className="deux-col">
            <Field id="tf-prod" label="Producteur"><input className="saisie" id="tf-prod" value={f.producer} onChange={set('producer')} maxLength={120} /></Field>
            <Field id="tf-beat" label="Beatmaker"><input className="saisie" id="tf-beat" value={f.beatmaker} onChange={set('beatmaker')} maxLength={120} /></Field>
            <Field id="tf-mix" label="Version">
              <select className="saisie" id="tf-mix" value={f.mix_version} onChange={set('mix_version')}><option value="">Non précisée</option><option value="maquette">Maquette</option><option value="mixed">Mixé</option></select>
            </Field>
            <Field id="tf-dispo" label="Disponibilité">
              <select className="saisie" id="tf-dispo" value={f.availability} onChange={set('availability')}><option value="">Non précisée</option><option value="exclusive">Exclusivité Kloud</option><option value="all_platforms">Sur toutes les plateformes</option></select>
            </Field>
            <Field id="tf-eng" label="Ingénieur du mastering"><input className="saisie" id="tf-eng" value={f.engineer} onChange={set('engineer')} maxLength={80} /></Field>
            <Field id="tf-studio" label="Studio du mastering"><input className="saisie" id="tf-studio" value={f.studio} onChange={set('studio')} maxLength={80} /></Field>
          </div>
        </>
      )}

      {step === 5 && (
        <>
          <p className="aide">Tout est facultatif. Utile aux pros, aux DJ et à ceux qui partagent tes revenus.</p>
          <div className="deux-col quatre">
            <Field id="tf-bpm" label="BPM"><input className="saisie" id="tf-bpm" type="number" min="40" max="220" value={f.bpm} onChange={set('bpm')} /></Field>
            <Field id="tf-key" label="Tonalité"><input className="saisie" id="tf-key" value={f.key} onChange={set('key')} placeholder="La mineur" maxLength={30} /></Field>
            <Field id="tf-date" label="Date de sortie"><input className="saisie" id="tf-date" type="date" value={f.release_date} onChange={set('release_date')} /></Field>
            <Field id="tf-isrc" label="ISRC"><input className="saisie" id="tf-isrc" value={f.isrc} onChange={set('isrc')} placeholder="FRXXX2600001" maxLength={20} /></Field>
          </div>
          <Field id="tf-details" label="Détails techniques du mastering"><input className="saisie" id="tf-details" value={f.details} onChange={set('details')} placeholder="24 bits, 96 kHz…" maxLength={300} /></Field>
          <fieldset className="coches-liste">
            <legend>Répartition des revenus</legend>
            <p className="aide">Affichée sur la fiche, pour informer tes auditeurs. Le versement, lui, arrive sur ta cagnotte.</p>
            {f.splits.map((s, i) => (
              <div className="part-ligne" key={i}>
                <input className="saisie" value={s.party} onChange={(e) => patch({ splits: f.splits.map((x, k) => (k === i ? { ...x, party: e.target.value } : x)) })} placeholder="Nom" aria-label={`Nom de l’ayant droit ${i + 1}`} maxLength={80} />
                <input className="saisie" value={s.role} onChange={(e) => patch({ splits: f.splits.map((x, k) => (k === i ? { ...x, role: e.target.value } : x)) })} placeholder="Rôle" aria-label={`Rôle de l’ayant droit ${i + 1}`} maxLength={60} />
                <input className="saisie" type="number" min="0" max="100" value={s.percent} onChange={(e) => patch({ splits: f.splits.map((x, k) => (k === i ? { ...x, percent: e.target.value } : x)) })} placeholder="%" aria-label={`Part de l’ayant droit ${i + 1} en pour cent`} />
                <button type="button" className="rond" onClick={() => patch({ splits: f.splits.filter((_, k) => k !== i) })} aria-label={`Retirer l’ayant droit ${i + 1}`}><TrashIcon /></button>
              </div>
            ))}
            <div className="ligne entre">
              <button type="button" className="lien-discret" onClick={() => patch({ splits: [...f.splits, { party: '', role: '', percent: '' }] })}>Ajouter une personne</button>
              {f.splits.length > 0 && <span className={shared > 100 ? 'alerte' : 'aide'}>{shared} % répartis</span>}
            </div>
          </fieldset>
        </>
      )}

      {step === 6 && (
        <Recap
          image={coverUrl}
          item={track || { track_id: 'nouveau' }}
          title={f.title || 'Sans titre'}
          check={check}
          rows={[
            ['Son', audio ? `${audio.name}${duration ? ` · ${clock(duration)}` : ''}` : track?.file_url ? 'Fichier actuel' : demo ? 'Son de démonstration' : 'Aucun', 0],
            ['Titre et genre', [f.title, f.genre].filter(Boolean).join(' · '), 1],
            ['Album', albums.find((a) => a.album_id === f.album_id)?.title || 'Hors album', 1],
            ['Prix', priceText(f.mode, f.amount), 2],
            ['Extrait', `${clock(Number(f.start) || 0)} → ${clock((Number(f.start) || 0) + (Number(f.length) || 15))}`, 3],
            ['Crédits', [f.producer, f.beatmaker, f.engineer].filter(Boolean).join(' · ') || 'Aucun', 4],
            ['Détails', [f.bpm && `${f.bpm} BPM`, f.key, f.release_date, f.splits.length ? `${shared} % répartis` : ''].filter(Boolean).join(' · ') || 'Aucun', 5],
          ]}
          note={editing ? '' : 'Publié, il apparaît tout de suite dans le catalogue. En brouillon, il n’est visible que de toi.'}
          goTo={setStep}
        />
      )}
    </Wizard>
  );
}

/** Choisir le passage que tout le monde peut écouter, et l'écouter tout de suite. */
function ExtractStep({ file, url, duration, start, length, onChange }) {
  const total = duration || 0;
  const max = Math.max(0, total - length);
  const audio = useRef(null);
  const timer = useRef(0);
  const [on, setOn] = useState(false);
  useEffect(() => () => (clearTimeout(timer.current), audio.current?.pause()), []);
  const play = () => {
    if (on) {
      audio.current?.pause();
      clearTimeout(timer.current);
      return setOn(false);
    }
    if (!audio.current) audio.current = new Audio(file ? URL.createObjectURL(file) : url);
    audio.current.currentTime = start;
    audio.current.play().catch(() => {});
    setOn(true);
    timer.current = setTimeout(() => (audio.current?.pause(), setOn(false)), length * 1000);
    return undefined;
  };
  return (
    <>
      <p className="aide">L’extrait est ce que tout le monde peut écouter avant d’acheter. Choisis le passage qui donne envie.</p>
      <Extract start={start} length={length} total={total} />
      <Field id="ex-start" label={`Début : ${clock(start)}`}>
        {total ? <input className="curseur" id="ex-start" type="range" min="0" max={max} step="1" value={Math.min(start, max)} onChange={(e) => onChange({ start: Number(e.target.value) })} /> : <input className="saisie" id="ex-start" type="number" min="0" value={start} onChange={(e) => onChange({ start: Number(e.target.value) })} />}
      </Field>
      <Field id="ex-len" label={`Durée : ${length} secondes`}>
        <input className="curseur" id="ex-len" type="range" min="5" max="60" step="1" value={length} onChange={(e) => onChange({ length: Number(e.target.value) })} />
      </Field>
      {(file || url) && <button type="button" className="pill fil" onClick={play}>{on ? <PauseIcon /> : <PlayIcon />} {on ? 'Arrêter' : 'Écouter l’extrait'}</button>}
    </>
  );
}

/**
 * La vérification : une ligne par réglage, chacune mène directement à son étape pour la corriger.
 * `rows` : [libellé, valeur, étape]. Une étape incomplète est signalée sur sa ligne.
 */
function Recap({ image, item, title, rows, note, goTo, check }) {
  return (
    <div className="recap">
      <div className="recap-tete">
        {image ? <img src={image} alt="" width="84" height="84" /> : <Cover item={item} width="84" height="84" />}
        <b>{title}</b>
      </div>
      <ul className="recap-lignes">
        {rows.map(([k, v, at]) => {
          const issue = check?.(at);
          return (
            <li key={k}>
              <button type="button" className={issue ? 'manque' : ''} onClick={() => goTo(at)}>
                <span className="recap-cle">{k}</span>
                <span className="recap-val">{issue || v || '—'}</span>
                <span className="recap-modif">Modifier</span>
              </button>
            </li>
          );
        })}
      </ul>
      {note && <p className="aide">{note}</p>}
    </div>
  );
}

/* ---------- album ---------- */

const ALBUM_STEPS = ['L’album', 'Les titres', 'Le prix', 'Les crédits', 'Vérifier'];

export function AlbumWizard({ album, tracks = [], onClose }) {
  const toast = useToast();
  const editing = Boolean(album);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [cover, setCover] = useState(null);
  const [dirty, setDirty] = useState(false);
  // La liste ordonnée des titres de l'album : existants ({ id }) ou nouveaux sons déposés ({ file, title }).
  const [items, setItems] = useState((album?.track_ids || []).map((id) => ({ id })));
  const [f, setF] = useState({ title: album?.title || '', description: album?.description || '', genre: '', mode: album ? priceModeOf(album) : 'fixe', amount: amountOf(album, 600), unit: '1.00', mix_version: album?.mix_version || '', availability: album?.availability || '', producer: album?.producer || '', beatmaker: album?.beatmaker || '' });
  const set = (k) => (e) => (setF({ ...f, [k]: e.target.value }), setDirty(true));
  const byId = new Map(tracks.map((t) => [t.track_id, t]));
  const fresh = items.filter((x) => x.file);
  const has = (id) => items.some((x) => x.id === id);
  const toggle = (id) => (setItems(has(id) ? items.filter((x) => x.id !== id) : [...items, { id }]), setDirty(true));
  const move = (i, dir) => {
    const next = [...items];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setItems(next);
    setDirty(true);
  };
  const drop = (files) => (setItems([...items, ...files.map((file) => ({ file, title: nameOf(file), key: `${file.name}-${file.size}-${Math.random()}` }))]), setDirty(true));

  const write = async () => {
    const ids = [];
    // Les sons déposés deviennent des titres en brouillon, au prix à l'unité choisi.
    for (const x of items) {
      if (x.id) {
        ids.push(x.id);
        continue;
      }
      const up = await api.post('/upload/audio', { file: x.file });
      const t = await api.post('/tracks', { title: x.title.trim() || nameOf(x.file), genre: f.genre.trim(), ...pricing('fixe', f.unit), ...up, duration_sec: await seconds(x.file), preview_duration_sec: 15 });
      ids.push(t.track_id);
    }
    const b = { title: f.title.trim() || 'Sans titre', description: f.description, ...pricing(f.mode, f.amount), track_ids: ids, mix_version: f.mix_version || null, availability: f.availability || null, producer: f.producer || null, beatmaker: f.beatmaker || null };
    if (cover) b.cover_url = (await api.post('/upload/cover', { file: cover })).cover_url;
    return album ? api.put(`/albums/${album.album_id}`, b) : api.post('/albums', b);
  };
  const { leave, finish } = useLeave({
    editing,
    dirty,
    onClose,
    saveDraft: () => write().then(() => toast.ok('Gardé en brouillon : tu le retrouves dans tes albums')).catch(toast.fail),
    saveEdit: () => write().then(() => toast.ok('Album mis à jour')).catch(toast.fail),
  });
  const save = async (publish = false) => {
    setBusy(true);
    try {
      const saved = await write();
      finish();
      if (publish) await api.put(`/artist/albums/${saved.album_id || album.album_id}/publish`, { published: true });
      toast.ok(publish ? 'Album publié, ses titres aussi' : editing ? 'Album mis à jour' : 'Album enregistré en brouillon');
      onClose();
    } catch (err) {
      toast.fail(err);
      setBusy(false);
    }
  };
  const check = (s) => {
    if (s === 0 && !f.title.trim()) return 'Donne un nom à ton album.';
    if (s === 1 && items.length === 0) return 'Ajoute au moins un titre : coche tes titres ou dépose des sons.';
    if (s === 1 && fresh.length && !f.genre.trim()) return 'Indique le genre des nouveaux titres.';
    if (s === 1 && fresh.some((x) => !x.title.trim())) return 'Chaque nouveau titre a besoin d’un nom.';
    if (s === 2 && (f.mode === 'fixe' || f.mode === 'libre-min') && toCents(f.amount) < 50) return 'Le montant minimum est de 0,50 €.';
    if (s === 2 && fresh.length && toCents(f.unit) < 50) return 'Le prix à l’unité des nouveaux titres est d’au moins 0,50 €.';
    return '';
  };
  const blocked = () => {
    const at = [0, 1, 2].find((i) => check(i));
    if (at === undefined) return false;
    setStep(at);
    toast.fail(check(at));
    return true;
  };
  const unitTotal = items.reduce((n, x) => n + (x.id ? (byId.get(x.id)?.is_free_price ? Number(byId.get(x.id)?.min_price) || 0 : Number(byId.get(x.id)?.price) || 0) : toCents(f.unit)), 0);
  const coverUrl = cover ? URL.createObjectURL(cover) : null;
  const others = tracks.filter((t) => !has(t.track_id));

  return (
    <Wizard
      title={editing ? 'Modifier l’album' : 'Créer un album'}
      steps={ALBUM_STEPS}
      editing={editing}
      step={step}
      setStep={setStep}
      check={check}
      busy={busy}
      leave={leave}
      onSave={() => blocked() || save(false)}
      onPublish={album?.status === 'published' ? null : () => blocked() || save(true)}
      publishLabel="Enregistrer et publier"
    >
      {step === 0 && (
        <>
          <div className="pochette-choix">
            {coverUrl ? <img src={coverUrl} alt="" width="96" height="96" /> : <Cover item={album || { album_id: 'nouveau' }} width="96" height="96" />}
            <Drop kind="image" onFiles={([file]) => (setCover(file), setDirty(true))} title={cover ? 'Changer d’image' : 'Glisse la pochette de l’album'} hint="Carrée, JPG ou PNG, 8 Mo maximum" compact />
          </div>
          <Field id="af-title" label="Nom de l’album"><input className="saisie" id="af-title" value={f.title} onChange={set('title')} maxLength={120} autoFocus /></Field>
          <Field id="af-desc" label="Description" hint="Facultatif"><textarea className="saisie" id="af-desc" rows={3} value={f.description} onChange={set('description')} maxLength={2000} /></Field>
        </>
      )}

      {step === 1 && (
        <>
          <Drop kind="audio" multiple onFiles={drop} title="Glisse les sons de l’album ici" hint="Plusieurs fichiers d’un coup : chacun devient un titre" />
          {items.length > 0 && (
            <ol className="ordre">
              {items.map((x, i) => {
                const t = x.id ? byId.get(x.id) : null;
                return (
                  <li key={x.id || x.key}>
                    <span className="rg">{i + 1}</span>
                    {x.file ? (
                      <input className="saisie" value={x.title} onChange={(e) => (setItems(items.map((y) => (y === x ? { ...y, title: e.target.value } : y))), setDirty(true))} aria-label={`Nom du titre ${i + 1}`} maxLength={120} />
                    ) : (
                      <span className="ordre-nom"><b>{t?.title || 'Titre'}</b><small>{t?.file_url ? 'déjà sur Kloud' : 'sans audio'}</small></span>
                    )}
                    <span className="ligne actions">
                      <button type="button" className="rond" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter"><UpIcon /></button>
                      <button type="button" className="rond bas" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Descendre"><UpIcon /></button>
                      <button type="button" className="rond" onClick={() => (setItems(items.filter((y) => y !== x)), setDirty(true))} aria-label="Retirer de l’album"><TrashIcon /></button>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {fresh.length > 0 && <GenrePicker label="Genre des nouveaux titres" value={f.genre} onChange={(genre) => setF((v) => ({ ...v, genre }))} />}
          {others.length > 0 && (
            <fieldset className="coches-liste">
              <legend>Ou ajoute des titres déjà sur Kloud</legend>
              {others.map((t) => (
                <label key={t.track_id} className="case"><input type="checkbox" checked={false} onChange={() => toggle(t.track_id)} /> {t.title}{t.album_id && t.album_id !== album?.album_id ? ' (dans un autre album, il en sera retiré)' : ''}</label>
              ))}
            </fieldset>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <PriceStep mode={f.mode} amount={f.amount} onMode={(mode) => (setF({ ...f, mode }), setDirty(true))} onAmount={(amount) => (setF({ ...f, amount }), setDirty(true))} what="l’album" />
          {unitTotal > 0 && f.mode === 'fixe' && <p className="aide">À l’unité, ces {items.length} titres coûtent {euros(unitTotal)}.</p>}
          {fresh.length > 0 && (
            <Field id="af-unit" label="Prix d’un nouveau titre acheté seul" hint={`Pour les ${fresh.length} sons déposés. Tu pourras le changer titre par titre.`}>
              <span className="champ-unite"><input className="saisie" id="af-unit" type="number" inputMode="decimal" min="0.5" step="0.01" value={f.unit} onChange={set('unit')} /><i>€</i></span>
            </Field>
          )}
        </>
      )}

      {step === 3 && (
        <>
          <p className="aide">Tout est facultatif ici.</p>
          <div className="deux-col">
          <Field id="af-prod" label="Producteur"><input className="saisie" id="af-prod" value={f.producer} onChange={set('producer')} maxLength={120} /></Field>
          <Field id="af-beat" label="Beatmaker"><input className="saisie" id="af-beat" value={f.beatmaker} onChange={set('beatmaker')} maxLength={120} /></Field>
          <Field id="af-mix" label="Version">
            <select className="saisie" id="af-mix" value={f.mix_version} onChange={set('mix_version')}><option value="">Non précisée</option><option value="maquette">Maquette</option><option value="mixed">Mixé</option></select>
          </Field>
          <Field id="af-dispo" label="Disponibilité">
            <select className="saisie" id="af-dispo" value={f.availability} onChange={set('availability')}><option value="">Non précisée</option><option value="exclusive">Exclusivité Kloud</option><option value="all_platforms">Sur toutes les plateformes</option></select>
          </Field>
          </div>
        </>
      )}

      {step === 4 && (
        <Recap
          image={coverUrl}
          item={album || { album_id: 'nouveau' }}
          title={f.title || 'Sans titre'}
          check={check}
          rows={[
            ['Nom et pochette', f.title, 0],
            ['Titres', `${items.length} titre${items.length > 1 ? 's' : ''}${fresh.length ? `, dont ${fresh.length} nouveau${fresh.length > 1 ? 'x' : ''}` : ''}`, 1],
            ['Ordre', items.map((x) => (x.id ? byId.get(x.id)?.title : x.title)).filter(Boolean).join(' · '), 1],
            ['Prix', priceText(f.mode, f.amount), 2],
            ['Crédits', [f.producer, f.beatmaker].filter(Boolean).join(' · ') || 'Aucun', 3],
          ]}
          note={editing ? '' : 'Publier l’album publie aussi ses titres. En brouillon, il n’est visible que de toi.'}
          goTo={setStep}
        />
      )}
    </Wizard>
  );
}
