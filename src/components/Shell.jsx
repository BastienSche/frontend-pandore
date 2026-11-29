/** Ce qui entoure toutes les pages : accès protégés, bandeau cookies, annonce du concours. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';
import { rememberPath, useAuth } from '../state/auth.jsx';
import { CloseIcon } from './Icons.jsx';
import { Symbol } from './Logo.jsx';
import { CONTEST_NAME, CONTEST_PAGE, useContests } from '../state/contests.jsx';

export function Protected({ children, artist = false, admin = false }) {
  const { user, ready } = useAuth();
  const { pathname, search } = useLocation();
  if (!ready) return <main className="page wrap"><p className="vide">Chargement…</p></main>;
  if (!user) {
    rememberPath(pathname + search);
    return <Navigate to="/login" replace />;
  }
  if (artist && user.role !== 'artist') return <Navigate to="/settings?tab=artist" replace />;
  if (admin && !user.is_admin) {
    return (
      <main className="page wrap">
        <div className="neant">
          <Symbol />
          <span className="mono">Accès refusé</span>
          <h1>Cette page est réservée à l’équipe.</h1>
          <Link className="pill fil" to="/browse">Retour au catalogue</Link>
        </div>
      </main>
    );
  }
  return children;
}

const CONSENT = 'kloud_cookie_consent';
export const getConsent = () => {
  try {
    return localStorage.getItem(CONSENT) || '';
  } catch {
    return '';
  }
};
export function setConsent(value) {
  try {
    localStorage.setItem(CONSENT, value);
  } catch {
    // choix non mémorisé
  }
  window.dispatchEvent(new Event('kloud-cookie-consent'));
}

/** Tant que ce n'est pas « accepté », aucune mesure d'audience ne part. */
export function CookieBanner() {
  const [consent, set] = useState(getConsent);
  useEffect(() => {
    const sync = () => set(getConsent());
    window.addEventListener('kloud-cookie-consent', sync);
    return () => window.removeEventListener('kloud-cookie-consent', sync);
  }, []);
  useEffect(() => {
    if (consent !== 'accepted') return;
    try {
      if (sessionStorage.getItem('kloud_analytics_sid')) return;
      sessionStorage.setItem('kloud_analytics_sid', '1');
    } catch {
      return;
    }
    api.post('/analytics/heartbeat').catch(() => {});
  }, [consent]);
  if (consent) return null;
  return (
    <div className="cookies" role="dialog" aria-label="Cookies">
      <p>Kloud utilise des cookies pour ta session, et, si tu l’acceptes, pour mesurer l’audience. <Link to="/cookies">En savoir plus</Link></p>
      <div className="ligne">
        <button type="button" className="pill fil" onClick={() => setConsent('refused')}>Refuser</button>
        <button type="button" className="pill plein" onClick={() => setConsent('accepted')}>Accepter</button>
      </div>
    </div>
  );
}

/** Annonce du concours en cours (artistes pour les artistes, tombola pour les autres), discrète et refermable. */
export function ContestNote() {
  const { pathname } = useLocation();
  const contests = useContests();
  const kind = contests.lead;
  const data = kind ? contests[kind] : null;
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem('kloud_contest_seen') || '';
    } catch {
      return '';
    }
  });
  const c = data?.contest;
  const id = c && (c.contest_id || c.fan_contest_id);
  const quiet = pathname === '/' || /^\/(concours|login|register|forgot-password|reset-password|auth|paiement|admin)/.test(pathname);
  if (!c || closed === id || quiet) return null;
  const close = () => {
    try {
      sessionStorage.setItem('kloud_contest_seen', id);
    } catch {
      // se réaffichera à la prochaine page
    }
    setClosed(id);
  };
  return (
    <div className="annonce">
      <Link to={CONTEST_PAGE[kind]} onClick={close}>
        <span className="mono">{CONTEST_NAME[kind]} · en cours</span>
        <b>{kind === 'fan' ? `Gagne ${c.prize_label}` : c.title}</b>
        {kind === 'fan' ? <span>1 € dépensé = 1 ticket pour le tirage</span> : c.prize_label && <span>À gagner : {c.prize_label}</span>}
      </Link>
      <button type="button" className="rond" onClick={close} aria-label="Fermer l’annonce"><CloseIcon /></button>
    </div>
  );
}
