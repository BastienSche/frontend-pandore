/**
 * Le concours fans : une tombola. Chaque euro payé sur Kloud pendant le concours donne un ticket ;
 * un ticket gratuit par compte reste possible sans achat. Tirage au sort à la fin, pondéré par les tickets.
 * Page d'un écran, accessible seulement pendant le concours.
 */
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { count, euros } from '../lib/format.js';
import { usePage } from '../lib/page.js';
import { useAuth } from '../state/auth.jsx';
import { CONTEST_PAGE, useContests } from '../state/contests.jsx';
import { useToast } from '../state/toast.jsx';
import { useCountdown } from './Contest.jsx';

const day = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const percent = (x) => (x >= 0.1 ? `${Math.round(x * 100)} %` : x > 0 ? `${(x * 100).toFixed(1).replace('.', ',')} %` : '0 %');

/** Le ticket : ce que la personne connectée a en jeu, et ce qu'il lui manque pour le suivant. */
function Ticket({ data, onFree, busy }) {
  const { user } = useAuth();
  const { contest, me } = data;
  const unit = contest.cents_per_ticket || 100;
  if (!user) {
    return (
      <div className="ticket">
        <span className="mono">Ton ticket</span>
        <p className="ticket-nombre">?</p>
        <p className="ticket-note">Connecte-toi pour suivre tes tickets : chaque achat t’en donne automatiquement.</p>
        <hr className="ticket-coupe" />
        <div className="ctas">
          <Link className="pill plein" to="/login">Me connecter</Link>
          <Link className="pill fil" to="/register">Créer un compte</Link>
        </div>
      </div>
    );
  }
  const progress = me ? (unit - me.next_ticket_cents) / unit : 0;
  return (
    <div className="ticket">
      <span className="mono">Tes tickets</span>
      <p className="ticket-nombre">{count(me?.tickets || 0)}</p>
      <p className="ticket-note">
        {me?.tickets ? <>Tes chances aujourd’hui : <b>{percent(me.chance)}</b></> : 'Pas encore de ticket : ton premier achat t’en donne.'}
      </p>
      <div className="ticket-jauge" role="progressbar" aria-valuemin={0} aria-valuemax={unit} aria-valuenow={unit - (me?.next_ticket_cents ?? unit)} aria-label="Vers le prochain ticket">
        <i style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="ticket-detail">
        {euros(me?.spent_cents || 0)} dépensés · encore {euros(me?.next_ticket_cents ?? unit)} pour le prochain ticket
      </p>
      <hr className="ticket-coupe" />
      <div className="ctas">
        <Link className="pill plein" to="/browse">Trouver des titres</Link>
        {contest.free_entry && !contest.winner && !me?.free_ticket && (
          <button type="button" className="pill fil" onClick={onFree} disabled={busy}>Ticket gratuit</button>
        )}
      </div>
      {me?.free_ticket && <p className="ticket-detail">Ton ticket gratuit est dans l’urne.</p>}
    </div>
  );
}

export default function FanContest() {
  usePage('Concours fans');
  const toast = useToast();
  const { fan, artist, ready } = useContests();
  const left = useCountdown(fan?.contest?.ends_at);
  const [busy, setBusy] = useState(false);
  if (!ready) return <main className="page wrap"><p className="vide">Chargement…</p></main>;
  if (!fan) return <Navigate to={artist ? CONTEST_PAGE.artist : '/'} replace />;

  const { contest } = fan;
  const unit = contest.cents_per_ticket || 100;
  const free = () => {
    setBusy(true);
    api
      .post(`/fan-contests/${contest.fan_contest_id}/free-entry`)
      .then(() => toast.ok('Ton ticket gratuit est dans l’urne'))
      .catch(toast.fail)
      .finally(() => setBusy(false));
  };

  return (
    <main className="concours tombola">
      <div className="concours-in wrap">
        <header className="concours-tete">
          <span className="mono direct"><i />Concours fans · {contest.winner ? 'tirage effectué' : 'en cours'}</span>
          {contest.winner && (
            <p className="gagnant">
              Le ticket gagnant est celui de <b>{contest.winner.name}</b>, avec {count(contest.winner.tickets)} ticket{contest.winner.tickets > 1 ? 's' : ''} sur {count(contest.winner.total_tickets)}. Bravo !
            </p>
          )}
          <h1>
            Gagne <em>{contest.prize_label}</em>.
          </h1>
          <p>{contest.prize_detail || 'Le lot est livré chez le gagnant.'} Chaque {unit === 100 ? 'euro' : euros(unit)} dépensé sur Kloud pendant le concours te donne un ticket. Tirage au sort le {day(contest.ends_at)}.</p>
          <ol className="tombola-etapes">
            <li><b>Écoute</b><span>Des extraits, autant que tu veux.</span></li>
            <li><b>Achète</b><span>{unit === 100 ? '1 € = 1 ticket' : `${euros(unit)} = 1 ticket`}, automatiquement.</span></li>
            <li><b>Tirage</b><span>Plus de tickets, plus de chances.</span></li>
          </ol>
          <dl className="faits">
            <div><dt>Fin dans</dt><dd>{left}</dd></div>
            <div><dt>Tickets en jeu</dt><dd>{count(fan.total_tickets || 0)}</dd></div>
            <div><dt>Participants</dt><dd>{count(fan.participants || 0)}</dd></div>
          </dl>
          <p className="reglement">
            {contest.free_entry ? 'Participation sans achat possible : un ticket gratuit par compte. ' : ''}
            Les ajouts gratuits ne donnent pas de ticket. Tirage pondéré par le nombre de tickets ; le gagnant est prévenu sur Kloud.
            {artist && <> · <Link to={CONTEST_PAGE.artist}>Concours artistes →</Link></>}
          </p>
        </header>

        <Ticket data={fan} onFree={free} busy={busy} />
      </div>
    </main>
  );
}
