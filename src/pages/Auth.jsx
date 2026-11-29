/** Connexion, inscription, mot de passe oublié, réinitialisation, retour Google. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../api/seed.js';
import { Symbol } from '../components/Logo.jsx';
import { REAL, api, useApi } from '../lib/api.js';
import { takePath, useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import { safePath, startGoogle, takeGoogle } from '../lib/safe.js';

function Frame({ kicker, title, children, footer }) {
  return (
    <main className="page wrap porte">
      <div className="porte-in">
        <Symbol className="porte-symbole" />
        <span className="mono">{kicker}</span>
        <h1>{title}</h1>
        {children}
        {footer && <p className="apres">{footer}</p>}
      </div>
    </main>
  );
}

function Field({ label, id, ...props }) {
  return (
    <label className="champ-bloc" htmlFor={id}>
      <span>{label}</span>
      <input className="saisie" id={id} {...props} />
    </label>
  );
}

function useAfterLogin() {
  const navigate = useNavigate();
  return (user) => navigate(user?.role === 'artist' && !sessionStorage.getItem('kloud_post_login') ? '/artist-dashboard' : takePath(), { replace: true });
}

export function Login() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const google = useApi('/auth/google/status').data?.configured;
  if (user && !busy) return <Navigate to={takePath()} replace />;

  const enter = async (mail, pass) => {
    setBusy(true);
    try {
      await login(mail, pass);
      navigate(takePath(), { replace: true });
    } catch (err) {
      toast.fail(err);
      setBusy(false);
    }
  };
  const withGoogle = async () => {
    startGoogle(); // le retour ne sera accepté que dans ce navigateur
    // Vrai Kloud : le serveur redirige vers Google, puis revient sur /auth/callback (comme l'ancien front).
    if (REAL) return window.location.assign('/api/auth/google/login');
    const { url } = await api.get('/auth/google/login');
    if (safePath(url)) navigate(url);
    return undefined;
  };
  return (
    <Frame kicker="Connexion" title="Content de te revoir." footer={<>Pas encore de compte ? <Link to="/register">Créer un compte</Link></>}>
      <form className="formulaire" onSubmit={(e) => (e.preventDefault(), enter(email, password))}>
        <Field label="E-mail" id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field label="Mot de passe" id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button type="submit" className="pill plein large" disabled={busy}>Se connecter</button>
        <Link className="lien-discret" to="/forgot-password">Mot de passe oublié ?</Link>
      </form>
      {google && <button type="button" className="pill fil large" onClick={withGoogle}>Continuer avec Google{REAL ? '' : ' (démo)'}</button>}
      {!REAL && <div className="demo">
        <p className="mono">Comptes de démonstration</p>
        {DEMO_ACCOUNTS.map((a) => (
          <button key={a.email} type="button" onClick={() => enter(a.email, DEMO_PASSWORD)} disabled={busy}>
            <b>{a.label}</b>
            <span>{a.note}</span>
          </button>
        ))}
      </div>}
    </Frame>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const toast = useToast();
  const after = useAfterLogin();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '', artist_name: '' });
  const [artist, setArtist] = useState(params.get('artiste') === '1');
  const [busy, setBusy] = useState(false);
  // Déjà connecté : l'inscription artiste se termine dans les réglages.
  if (user && !busy) return <Navigate to={artist && user.role !== 'artist' ? '/settings?tab=artist' : takePath()} replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register({ ...form, artist_name: artist ? form.artist_name : '' });
      toast.ok('Compte créé');
      after(artist ? { role: 'artist' } : null);
    } catch (err) {
      toast.fail(err);
      setBusy(false);
    }
  };
  return (
    <Frame kicker="Inscription" title="Crée ton compte." footer={<>Déjà un compte ? <Link to="/login">Se connecter</Link></>}>
      <form className="formulaire" onSubmit={submit}>
        <Field label="Ton nom" id="reg-name" autoComplete="name" value={form.name} onChange={set('name')} required maxLength={80} />
        <Field label="E-mail" id="reg-email" type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
        <Field label="Mot de passe (8 caractères minimum)" id="reg-password" type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={set('password')} required />
        <label className="case"><input type="checkbox" checked={artist} onChange={(e) => setArtist(e.target.checked)} /> Je suis artiste, je veux publier ma musique</label>
        {artist && <Field label="Nom d’artiste" id="reg-artist" value={form.artist_name} onChange={set('artist_name')} required maxLength={60} />}
        {artist && <p className="aide">Le passage en compte artiste est définitif.</p>}
        <button type="submit" className="pill plein large" disabled={busy}>Créer mon compte</button>
        <p className="aide">En créant un compte, tu acceptes les <Link to="/cgu">CGU</Link> et la <Link to="/confidentialite">politique de confidentialité</Link>.</p>
      </form>
    </Frame>
  );
}

export function Forgot() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const submit = (e) => {
    e.preventDefault();
    api.post('/auth/forgot-password', { email }).then(setResult).catch(toast.fail);
  };
  return (
    <Frame kicker="Mot de passe oublié" title="On t’envoie un lien." footer={<Link to="/login">Retour à la connexion</Link>}>
      {result ? (
        <div className="encart">
          <p>Si un compte existe avec cette adresse, un lien de réinitialisation vient d’être créé.</p>
          <p className="aide">{REAL ? 'Regarde ta boîte de réception (et les indésirables). Le lien ouvre le site Kloud.' : `Aucun e-mail ne part de cette version de démonstration. ${result.demo_reset_url ? 'Voici le lien qu’il contiendrait :' : 'Aucun compte ne correspond à cette adresse.'}`}</p>
          {result.demo_reset_url && <Link className="pill plein" to={result.demo_reset_url}>Choisir un nouveau mot de passe</Link>}
        </div>
      ) : (
        <form className="formulaire" onSubmit={submit}>
          <Field label="E-mail du compte" id="forgot-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <button type="submit" className="pill plein large">Envoyer le lien</button>
        </form>
      )}
    </Frame>
  );
}

export function Reset() {
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const submit = (e) => {
    e.preventDefault();
    api.post('/auth/reset-password', { token: params.get('token'), new_password: password })
      .then(() => (toast.ok('Mot de passe changé, tu peux te connecter'), navigate('/login', { replace: true })))
      .catch(toast.fail);
  };
  return (
    <Frame kicker="Nouveau mot de passe" title="Choisis-en un nouveau." footer={<Link to="/login">Retour à la connexion</Link>}>
      {params.get('token') ? (
        <form className="formulaire" onSubmit={submit}>
          <Field label="Nouveau mot de passe (8 caractères minimum)" id="reset-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit" className="pill plein large">Enregistrer</button>
        </form>
      ) : (
        <p className="vide">Ce lien est incomplet. <Link to="/forgot-password">Demander un nouveau lien</Link></p>
      )}
    </Frame>
  );
}

/** Fin de la connexion Google : on prend le jeton, on nettoie l'URL tout de suite, on charge le compte. */
export function AuthCallback() {
  const { withToken } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const token = params.get('access_token') || params.get('token') || params.get('session_token');
    window.history.replaceState(null, '', '/auth/callback');
    // Un jeton arrivé sans connexion lancée ici (lien envoyé par un tiers) est refusé.
    if (!token || params.get('error') || !takeGoogle()) {
      toast.fail('Connexion Google annulée');
      navigate('/login', { replace: true });
      return;
    }
    withToken(token, params.get('refresh_token'))
      .then(() => navigate(takePath(), { replace: true }))
      .catch(() => (toast.fail('Connexion Google impossible, réessaie'), navigate('/login', { replace: true })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <main className="page wrap"><p className="vide">Connexion en cours…</p></main>;
}
