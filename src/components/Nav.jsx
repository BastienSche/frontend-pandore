import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api, useApi } from '../lib/api.js';
import { artistAvatar } from '../lib/fingerprint.js';
import { fullDate } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { BellIcon, CloseIcon, MenuIcon } from './Icons.jsx';
import { Wordmark } from './Logo.jsx';
import ThemePicker from './ThemePicker.jsx';
import { CONTEST_PAGE, useContests } from '../state/contests.jsx';
import { safePath } from '../lib/safe.js';

/** Ferme un menu au clic extérieur, à Échap, et au changement de page. */
function useDismiss(open, close) {
  const ref = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => close(), [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => !ref.current?.contains(e.target) && close();
    const key = (e) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

function Bell() {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const { data } = useApi('/notifications');
  const unread = data?.unread || 0;
  const toggle = () => {
    if (!open && unread) api.post('/notifications/read-all').catch(() => {});
    setOpen(!open);
  };
  return (
    <div className="menu-ancre" ref={ref}>
      <button type="button" className="rond" onClick={toggle} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} non lues` : 'Notifications'}>
        <BellIcon />
        {unread > 0 && <i className="pastille">{unread}</i>}
      </button>
      {open && (
        <div className="menu large">
          <p className="mono menu-tete">Notifications</p>
          {(data?.items || []).length === 0 && <p className="aide">Rien pour l’instant.</p>}
          {(data?.items || []).map((n) => (
            <Link key={n.notification_id} to={safePath(n.link) || '/'} className="notif">
              <b>{n.title}</b>
              <span>{n.body}</span>
              <small className="mono">{fullDate(n.created_at)}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Account() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div className="menu-ancre" ref={ref}>
      <button type="button" className="avatar" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Mon compte">
        <img src={artistAvatar(user)} alt="" width="40" height="40" />
      </button>
      {open && (
        <div className="menu">
          <p className="menu-tete"><b>{user.artist_name || user.name}</b><span className="mono">{user.email}</span></p>
          <Link to="/library">Bibliothèque</Link>
          <Link to="/playlists">Playlists</Link>
          {user.role === 'artist' ? <Link to="/artist-dashboard">Espace artiste</Link> : <Link to="/settings?tab=artist">Devenir artiste</Link>}
          <Link to="/settings">Réglages</Link>
          {user.is_admin && <Link to="/admin">Admin</Link>}
          <button type="button" onClick={() => logout().then(() => navigate('/'))}>Déconnexion</button>
        </div>
      )}
    </div>
  );
}

export default function Nav() {
  const { user, ready } = useAuth();
  const [sheet, setSheet] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setSheet(false), [pathname]);
  // « Concours » n'apparaît que pendant un concours, et mène à celui qui concerne la personne.
  const { lead } = useContests();
  const contest = lead ? [[CONTEST_PAGE[lead], 'Concours']] : [];
  const links = user
    ? [['/browse', 'Découvrir'], ['/library', 'Bibliothèque'], ['/playlists', 'Playlists'], ...contest]
    : [['/browse', 'Découvrir'], ['/nous-decouvrir', 'Le projet'], ...contest];
  return (
    <header className="nav">
      <div className="nav-in">
        <Link className="logo" to="/" aria-label="Kloud, accueil">
          <Wordmark className="logo-kloud" />
        </Link>
        <nav className="nav-links" aria-label="Navigation principale">
          {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
        </nav>
        <div className="nav-cta">
          {!ready ? null : user ? (
            <>
              <Bell />
              <Account />
            </>
          ) : (
            <>
              <Link className="txt" to="/login">Connexion</Link>
              <Link className="pill plein" to="/register">Créer un compte</Link>
            </>
          )}
          <button type="button" className="rond burger" onClick={() => setSheet(true)} aria-label="Menu"><MenuIcon /></button>
        </div>
      </div>
      {sheet && (
        <div className="feuille" role="dialog" aria-label="Menu">
          <button type="button" className="rond" onClick={() => setSheet(false)} aria-label="Fermer"><CloseIcon /></button>
          {links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          {user?.role === 'artist' && <Link to="/artist-dashboard">Espace artiste</Link>}
          {user ? <Link to="/settings">Réglages</Link> : <Link to="/login">Connexion</Link>}
          <Link to="/aide">Aide</Link>
          <ThemePicker inline />
        </div>
      )}
    </header>
  );
}
