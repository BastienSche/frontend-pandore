import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetDb } from '../api/db.js';
import { Tabs, Toggle } from '../components/Charts.jsx';
import { getConsent, setConsent } from '../components/Shell.jsx';
import { REAL, api, setToken } from '../lib/api.js';
import { artistAvatar, customAvatar } from '../lib/fingerprint.js';
import { usePage } from '../lib/page.js';
import { Profile, Wallet } from './Dashboard.jsx';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';

const TABS = [['account', 'Compte'], ['audio', 'Audio'], ['notifications', 'Notifications'], ['privacy', 'Confidentialité'], ['artist', 'Artiste']];

export default function Settings() {
  const { user, settings, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'account';
  const [name, setName] = useState(user.name);
  const [pass, setPass] = useState({ current_password: '', new_password: '' });
  const [artistName, setArtistName] = useState('');
  const [consent, setLocalConsent] = useState(getConsent);
  useEffect(() => setName(user.name), [user.name]);
  usePage('Réglages');
  // Retour de l'inscription Stripe lancée depuis cet écran.
  const back = params.get('connect');
  useEffect(() => {
    if (!back) return;
    if (back === 'return') toast.ok('Retour de Stripe : l’état de tes retraits est à jour');
    if (back === 'refresh') toast.say('L’inscription Stripe n’est pas terminée : relance « Activer les retraits »');
    setParams({ tab: 'artist' }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back]);

  const saveAccount = (body, message) => api.put('/users/me', body).then((u) => (setUser(u), toast.ok(message))).catch(toast.fail);
  const flip = (key) => (value) => api.put('/users/me/settings', { [key]: value }).catch(toast.fail);
  const s = settings || {};
  const becomeArtist = (e) => {
    e.preventDefault();
    api.put('/auth/role', null, { new_role: 'artist', artist_name: artistName }).then((u) => (setUser(u), toast.ok('Bienvenue côté artistes'), navigate('/artist-dashboard'))).catch(toast.fail);
  };
  const choose = (value) => (setConsent(value), setLocalConsent(value));
  const wipe = () => {
    resetDb();
    setToken('');
    window.location.assign('/');
  };

  return (
    <main className={`page wrap ${tab === 'artist' && user.role === 'artist' ? '' : 'etroit'}`}>
      <header className="page-tete">
        <span className="mono">Ton compte</span>
        <h1>Réglages</h1>
      </header>
      <div className="filtres"><Tabs tabs={TABS} value={tab} onChange={(id) => setParams(id === 'account' ? {} : { tab: id }, { replace: true })} /></div>

      {tab === 'account' && (
        <div className="blocs">
          <section className="bloc">
            <h2>Profil</h2>
            <div className="profil-ligne">
              <img className="avatar-grand" src={artistAvatar(user)} alt="" width="84" height="84" />
              <div className="ligne">
                <label className="pill fil">Changer la photo<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && saveAccount({ picture: e.target.files[0] }, 'Photo mise à jour')} /></label>
                {customAvatar(user) && <button type="button" className="pill fil" onClick={() => saveAccount({ picture: '' }, 'Photo retirée')}>Retirer</button>}
              </div>
            </div>
            <form className="formulaire" onSubmit={(e) => (e.preventDefault(), saveAccount({ name }, 'Nom mis à jour'))}>
              <label className="champ-bloc" htmlFor="set-name"><span>Nom</span><input className="saisie" id="set-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></label>
              <label className="champ-bloc" htmlFor="set-email"><span>E-mail</span><input className="saisie" id="set-email" value={user.email} readOnly /></label>
              <button type="submit" className="pill plein">Enregistrer</button>
            </form>
          </section>
          {!REAL && <section className="bloc">
            <h2>Mot de passe</h2>
            <form className="formulaire" onSubmit={(e) => (e.preventDefault(), saveAccount(pass, 'Mot de passe changé').then(() => setPass({ current_password: '', new_password: '' })))}>
              <label className="champ-bloc" htmlFor="set-cur"><span>Mot de passe actuel</span><input className="saisie" id="set-cur" type="password" autoComplete="current-password" value={pass.current_password} onChange={(e) => setPass({ ...pass, current_password: e.target.value })} /></label>
              <label className="champ-bloc" htmlFor="set-new"><span>Nouveau mot de passe (8 caractères minimum)</span><input className="saisie" id="set-new" type="password" autoComplete="new-password" minLength={8} value={pass.new_password} onChange={(e) => setPass({ ...pass, new_password: e.target.value })} required /></label>
              <button type="submit" className="pill plein">Changer</button>
            </form>
          </section>}
          {REAL && <section className="bloc">
            <h2>Mot de passe</h2>
            <p className="aide">Pour le changer, passe par « Mot de passe oublié » : tu reçois un lien par e-mail.</p>
            <div className="ligne"><Link className="pill fil" to="/forgot-password">Mot de passe oublié</Link></div>
          </section>}
          <section className="bloc">
            <h2>Session</h2>
            <div className="ligne"><button type="button" className="pill fil" onClick={() => logout().then(() => navigate('/'))}>Se déconnecter</button></div>
          </section>
          {!REAL && <section className="bloc">
            <h2>Données de démonstration</h2>
            <p className="aide">Cette version tourne seule, dans ton navigateur. Tu peux tout remettre comme au premier lancement : comptes, achats, titres déposés.</p>
            <div className="ligne"><button type="button" className="pill fil" onClick={wipe}>Remettre les données d’origine</button></div>
          </section>}
        </div>
      )}

      {tab === 'audio' && (
        <section className="bloc">
          <Toggle label="Normaliser le volume" note="Plafonne le volume pour éviter les écarts entre deux titres." checked={Boolean(s.normalize_volume)} onChange={flip('normalize_volume')} />
          <Toggle label="Lecture automatique" note="Enchaîne sur le titre suivant de la file." checked={Boolean(s.autoplay)} onChange={flip('autoplay')} />
          <Toggle label="Qualité maximale" note="Lit le fichier original quand il est à toi." checked={Boolean(s.high_quality_streaming)} onChange={flip('high_quality_streaming')} />
        </section>
      )}

      {tab === 'notifications' && (
        <section className="bloc">
          <Toggle label="Nouvelles sorties" note="Quand un artiste que tu suis publie un titre." checked={Boolean(s.notifications_new_releases)} onChange={flip('notifications_new_releases')} />
          <Toggle label="Achats et ventes" note="Confirmation d’achat, et ventes si tu es artiste." checked={Boolean(s.notifications_purchases)} onChange={flip('notifications_purchases')} />
          <Toggle label="J’aime et abonnés" checked={Boolean(s.notifications_likes)} onChange={flip('notifications_likes')} />
          <Toggle label="Recommandations" checked={Boolean(s.notifications_recommendations)} onChange={flip('notifications_recommendations')} />
        </section>
      )}

      {tab === 'privacy' && (
        <div className="blocs">
          <section className="bloc">
            <Toggle label="Partager mon activité d’écoute" note="Les artistes voient que tu as écouté leurs titres." checked={Boolean(s.privacy_share_listening_activity)} onChange={flip('privacy_share_listening_activity')} />
            <Toggle label="Publicités personnalisées" note="Kloud n’affiche pas de publicité aujourd’hui." checked={Boolean(s.privacy_personalized_ads)} onChange={flip('privacy_personalized_ads')} />
          </section>
          <section className="bloc">
            <h2>Mesure d’audience</h2>
            <p className="aide">Choix actuel : {consent === 'accepted' ? 'acceptée' : consent === 'refused' ? 'refusée' : 'pas encore choisi'}. Détails sur la page <Link to="/cookies">Cookies</Link>.</p>
            <div className="ligne">
              <button type="button" className="pill fil" aria-pressed={consent === 'refused'} onClick={() => choose('refused')}>Refuser</button>
              <button type="button" className="pill plein" aria-pressed={consent === 'accepted'} onClick={() => choose('accepted')}>Accepter</button>
            </div>
          </section>
        </div>
      )}

      {tab === 'artist' && user.role === 'artist' && (
        <div className="blocs">
          <section className="bloc">
            <h2>Tu publies sous le nom {user.artist_name}</h2>
            <p className="aide">Titres, albums et statistiques se gèrent dans l’espace artiste. Ton profil public et tes retraits se règlent aussi ici.</p>
            <div className="ligne"><Link className="pill plein" to="/artist-dashboard">Ouvrir l’espace artiste</Link><Link className="pill fil" to={`/artist/${user.user_id}`}>Voir mon profil public</Link></div>
          </section>
          <Profile />
          <Wallet returnTo="settings" />
        </div>
      )}

      {tab === 'artist' && user.role !== 'artist' && (
        <section className="bloc">
          {(
            <>
              <h2>Publier ta musique</h2>
              <p className="aide">Tu fixes ton prix, tu reçois 95 % de chaque vente, tu retires ta cagnotte dès 10 €. Le passage en compte artiste est définitif.</p>
              <form className="formulaire" onSubmit={becomeArtist}>
                <label className="champ-bloc" htmlFor="set-artist"><span>Nom d’artiste</span><input className="saisie" id="set-artist" value={artistName} onChange={(e) => setArtistName(e.target.value)} required maxLength={60} /></label>
                <button type="submit" className="pill accent">Devenir artiste</button>
              </form>
            </>
          )}
        </section>
      )}
    </main>
  );
}
