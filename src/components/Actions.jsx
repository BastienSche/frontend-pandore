/** Les actions sur un contenu : acheter, aimer, suivre, ranger dans une playlist, partager, télécharger. */
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { audioBlob } from '../api/audio.js';
import { api, useApi } from '../lib/api.js';
import { euros, priceLabel, toCents } from '../lib/format.js';
import { rememberPath, useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import { DownIcon, HeartIcon, PlusIcon, ShareIcon } from './Icons.jsx';
import Modal from './Modal.jsx';
import { QrCode, shareUrl } from './Share.jsx';
import { isStripeUrl, safePath } from '../lib/safe.js';

/** Renvoie une fonction : vrai si l'utilisateur est connecté, sinon l'envoie se connecter et mémorise la page (ou `back`). */
export function useGate(back) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return () => {
    if (user) return true;
    rememberPath(back || pathname + search); // `back` : où revenir après la connexion, si ce n'est pas ici
    navigate('/login');
    return false;
  };
}

/**
 * Acheter ou ajouter. Applique les quatre cas de prix :
 * gratuit → ajout direct ; prix fixe → paiement ; prix libre → montant au choix (0 = ajout direct) ;
 * prix libre avec minimum → paiement d'au moins le minimum.
 */
export function BuyButton({ item, type = 'track', className = 'pill accent', short = false, back }) {
  const { user, ownedTrack, ownsAlbum } = useAuth();
  const gate = useGate(back);
  const toast = useToast();
  const navigate = useNavigate();
  const id = type === 'album' ? item.album_id : item.track_id;
  const libre = Boolean(item.is_free_price);
  const min = libre ? Math.round(Number(item.min_price) || 0) : 0;
  const price = Math.round(Number(item.price) || 0);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(((min || 300) / 100).toFixed(2));
  const [busy, setBusy] = useState(false);

  if (user && item.artist_id === user.user_id) return <Link className="pill fil" to="/artist-dashboard">{short ? 'À toi' : type === 'album' ? 'C’est ton album' : 'C’est ton titre'}</Link>;
  if (type === 'album' ? ownsAlbum(id) : ownedTrack(id)) return <Link className="pill fil" to={`/library/${type}s/${id}`}>{short ? 'À toi ✓' : 'Dans ta bibliothèque ✓'}</Link>;

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.fail(err);
    } finally {
      setBusy(false);
    }
  };
  const add = () => run(async () => {
    await api.post('/purchases/library', { item_type: type, item_id: id });
    setOpen(false);
    toast.ok('Ajouté à ta bibliothèque');
  });
  const pay = (amount_cents) => run(async () => {
    const r = await api.post('/purchases/checkout', { item_type: type, item_id: id, origin_url: window.location.origin, amount_cents });
    // Démo : page de paiement interne. Vrai serveur : page de paiement Stripe.
    if (isStripeUrl(r.url)) window.location.assign(r.url);
    else if (safePath(r.url)) navigate(r.url);
    else throw new Error('Adresse de paiement inattendue');
  });
  const click = (e) => {
    e.preventDefault();
    if (!gate()) return;
    if (libre) setOpen(true);
    else if (price === 0) add();
    else pay();
  };
  const c = toCents(amount);
  const label = !libre && price === 0 ? 'Ajouter · Gratuit' : `Acheter · ${priceLabel(item)}`;

  return (
    <>
      <button type="button" className={className} onClick={click} disabled={busy}>{label}</button>
      {open && (
        <Modal title="Prix libre" onClose={() => setOpen(false)}>
          <p className="aide">{item.title} · {item.artist_name}. {min ? `Minimum ${euros(min)}.` : 'Tu donnes ce que tu veux, même rien.'}</p>
          <label className="champ-ligne" htmlFor="montant-libre">
            <span>Ton prix</span>
            <span className="champ-euro"><input id="montant-libre" type="number" inputMode="decimal" min={min / 100} step="0.5" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />€</span>
          </label>
          <div className="choix">
            {[...new Set([min, 200, 500, 1000].filter((v) => v >= min))].map((v) => (
              <button key={v} type="button" aria-pressed={c === v} onClick={() => setAmount((v / 100).toFixed(2))}>{v === 0 ? 'Gratuit' : euros(v)}</button>
            ))}
          </div>
          {c > 0 && <p className="aide">L’artiste reçoit {euros(c - Math.round(c * 0.05))}, Kloud prélève {euros(Math.round(c * 0.05))}.</p>}
          {c < min ? <p className="alerte">Le minimum est de {euros(min)}.</p> : null}
          <button type="button" className="pill accent large" disabled={busy || c < min} onClick={() => (c === 0 ? add() : pay(c))}>{c === 0 ? 'Ajouter gratuitement' : `Payer ${euros(c)}`}</button>
        </Modal>
      )}
    </>
  );
}

export function Heart({ type = 'track', id, className = 'rond' }) {
  const { likes } = useAuth();
  const gate = useGate();
  const toast = useToast();
  const on = likes[type].has(id);
  const click = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!gate()) return;
    (on ? api.del('/likes', { item_type: type, item_id: id }) : api.post('/likes', { item_type: type, item_id: id })).catch(toast.fail);
  };
  return (
    <button type="button" className={`${className} coeur`} aria-pressed={on} aria-label={on ? 'Ne plus aimer' : 'J’aime'} onClick={click}>
      <HeartIcon filled={on} />
    </button>
  );
}

export function FollowButton({ artistId }) {
  const { user, following } = useAuth();
  const gate = useGate();
  const toast = useToast();
  if (user?.user_id === artistId) return null;
  const on = following.has(artistId);
  const click = () => gate() && (on ? api.del('/follows', { artist_id: artistId }) : api.post('/follows', { artist_id: artistId })).catch(toast.fail);
  return <button type="button" className={`pill ${on ? 'fil' : 'plein'}`} aria-pressed={on} onClick={click}>{on ? 'Abonné ✓' : 'Suivre'}</button>;
}

/** Partager une page : copier le lien, passer par le partage du téléphone, ou montrer un QR code. */
export function ShareButton({ path, title = '', className = 'pill fil' }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const where = path || window.location.pathname;
  const url = shareUrl(where);
  const copy = () => navigator.clipboard?.writeText(url).then(() => toast.ok('Lien copié')).catch(() => toast.fail('Copie impossible sur ce navigateur'));
  const send = () => navigator.share({ title: title || 'Kloud', url }).catch(() => {});
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><ShareIcon /> Partager</button>
      {open && (
        <Modal title="Partager" onClose={() => setOpen(false)}>
          {title && <p className="aide">{title}</p>}
          <input className="saisie" value={url} readOnly aria-label="Lien de la page" onFocus={(e) => e.target.select()} />
          <div className="ligne">
            <button type="button" className="pill plein" onClick={copy}>Copier le lien</button>
            {typeof navigator.share === 'function' && <button type="button" className="pill fil" onClick={send}>Envoyer…</button>}
          </div>
          <figure className="qr">
            <QrCode text={url} size={200} />
            <figcaption className="aide">À scanner : il ouvre cette page sur {url.replace(/^https?:\/\//, '').split('/')[0]}.</figcaption>
          </figure>
        </Modal>
      )}
    </>
  );
}

export function AddToPlaylist({ track }) {
  const gate = useGate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const { data } = useApi(open ? '/playlists' : null);
  const toggle = (p) => (p.track_ids.includes(track.track_id) ? api.del(`/playlists/${p.playlist_id}/tracks/${track.track_id}`) : api.post(`/playlists/${p.playlist_id}/tracks`, { track_id: track.track_id })).catch(toast.fail);
  const create = async (e) => {
    e.preventDefault();
    try {
      const p = await api.post('/playlists', { name });
      await api.post(`/playlists/${p.playlist_id}/tracks`, { track_id: track.track_id });
      setName('');
      toast.ok(`Ajouté à ${p.name}`);
    } catch (err) {
      toast.fail(err);
    }
  };
  return (
    <>
      <button type="button" className="pill fil" onClick={() => gate() && setOpen(true)}><PlusIcon /> Playlist</button>
      {open && (
        <Modal title="Ajouter à une playlist" onClose={() => setOpen(false)}>
          <ul className="coches">
            {(data || []).map((p) => (
              <li key={p.playlist_id}>
                <button type="button" aria-pressed={p.track_ids.includes(track.track_id)} onClick={() => toggle(p)}>
                  <span>{p.name}</span>
                  <span className="mono">{p.track_ids.includes(track.track_id) ? 'Ajouté ✓' : `${p.track_ids.length} titre${p.track_ids.length > 1 ? 's' : ''}`}</span>
                </button>
              </li>
            ))}
            {data?.length === 0 && <li className="aide">Tu n’as pas encore de playlist.</li>}
          </ul>
          <form className="ligne" onSubmit={create}>
            <input className="saisie" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle playlist" aria-label="Nom de la nouvelle playlist" required maxLength={80} />
            <button type="submit" className="pill plein">Créer</button>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Téléchargement du fichier complet, réservé à ce que l'on possède. */
export function DownloadButton({ track, className = 'pill fil', label = 'Télécharger' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const blob = await audioBlob(track);
      const ext = blob.type.includes('wav') ? 'wav' : blob.type.split('/')[1]?.split(';')[0] || 'audio';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${track.artist_name} - ${track.title}`.replace(/[\\/:*?"<>|]+/g, ' ').trim() + `.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (err) {
      toast.fail(err);
    } finally {
      setBusy(false);
    }
  };
  return <button type="button" className={className} onClick={save} disabled={busy} aria-label={`Télécharger ${track.title}`}><DownIcon /> {busy ? 'Préparation…' : label}</button>;
}
