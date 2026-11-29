import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fingerprint } from '../lib/fingerprint.js';
import { api, imageUrl, useApi } from '../lib/api.js';
import { euros } from '../lib/format.js';
import { useContests } from '../state/contests.jsx';
import { useToast } from '../state/toast.jsx';
import { usePage } from '../lib/page.js';

/**
 * Page de paiement simulée. Sur le vrai service, c'est Stripe Checkout qui s'affiche ici ;
 * dans essais, aucune carte n'est demandée et rien n'est débité. Le retour suit le même chemin :
 * `/library?session_id=…` si payé, `/browse` si abandonné.
 */
export default function Checkout() {
  usePage('Paiement');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const id = params.get('session_id');
  const { data: s, error } = useApi(id ? `/checkout/${id}` : null);
  const [busy, setBusy] = useState(false);
  const { fan } = useContests();
  const act = (what) => {
    setBusy(true);
    api.post(`/checkout/${id}/${what}`).then((r) => navigate(r.url, { replace: true })).catch((err) => (toast.fail(err), setBusy(false)));
  };
  if (!id || error) return <main className="page wrap"><p className="vide">Cette session de paiement n’existe pas ou a expiré.</p></main>;
  if (!s) return <main className="page wrap"><p className="vide">Chargement…</p></main>;
  return (
    <main className="page wrap porte">
      <div className="porte-in caisse">
        <span className="mono">Paiement · simulation</span>
        <h1>Récapitulatif</h1>
        <div className="caisse-article">
          <img src={imageUrl(s.cover_url, 256) || fingerprint(s.cover_id)} alt="" width="72" height="72" />
          <div>
            <b>{s.title}</b>
            <span>{s.artist_name} · {s.item_type === 'album' ? 'Album' : 'Titre'}</span>
          </div>
          <strong>{euros(s.amount_cents)}</strong>
        </div>
        <dl className="credits">
          <div><dt>L’artiste reçoit</dt><dd>{euros(s.seller_net_cents)}</dd></div>
          <div><dt>Commission Kloud (5 %)</dt><dd>{euros(s.platform_fee_cents)}</dd></div>
          <div><dt>Total</dt><dd>{euros(s.amount_cents)}</dd></div>
        </dl>
        {fan && s.amount_cents >= (fan.contest.cents_per_ticket || 100) && (
          <p className="encart en-ligne">Concours fans : cet achat te donne <b>{Math.floor(s.amount_cents / (fan.contest.cents_per_ticket || 100))} ticket{s.amount_cents >= 2 * (fan.contest.cents_per_ticket || 100) ? 's' : ''}</b> pour gagner {fan.contest.prize_label}.</p>
        )}
        <p className="encart">Paiement simulé : aucune carte n’est demandée et rien n’est débité. En production, cette étape est la page de paiement Stripe.</p>
        {s.status === 'open' ? (
          <div className="ligne">
            <button type="button" className="pill accent large" disabled={busy} onClick={() => act('pay')}>Payer {euros(s.amount_cents)}</button>
            <button type="button" className="pill fil" disabled={busy} onClick={() => act('cancel')}>Annuler</button>
          </div>
        ) : (
          <p className="vide">Cette session est {s.status === 'paid' ? 'déjà payée' : 'annulée'}.</p>
        )}
      </div>
    </main>
  );
}
