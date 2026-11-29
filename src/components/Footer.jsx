import { Link } from 'react-router-dom';
import { HOSTED, REAL, switchMode } from '../lib/api.js';
import { Contours } from './Logo.jsx';
import { CONTEST_NAME, CONTEST_PAGE, useContests } from '../state/contests.jsx';

export default function Footer() {
  const { lead } = useContests();
  return (
    <footer className="pied">
      <div className="wrap">
        <Contours className="symbole" />
        <nav className="liens" aria-label="Pied de page">
          <Link to="/">Accueil</Link>
          <Link to="/browse">Découvrir</Link>
          <Link to="/nous-decouvrir">Le projet</Link>
          {lead && <Link to={CONTEST_PAGE[lead]}>{CONTEST_NAME[lead]}</Link>}
          <Link to="/logos">Logos</Link>
          <Link to="/aide">Aide</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/cgu">CGU</Link>
          <Link to="/cgv">CGV</Link>
          <Link to="/mentions-legales">Mentions légales</Link>
          <Link to="/confidentialite">Confidentialité</Link>
          <Link to="/cookies">Cookies</Link>
        </nav>
        <div className="fin mono">
          <span>support@kloud-music.fr</span>
          <span>Paiements sécurisés par Stripe</span>
          {/* La bascule vers la démonstration n'existe qu'en local ; en ligne, seul le vrai Kloud est servi. */}
          {(!HOSTED || !REAL) && (
            <span>
              {REAL ? 'Branché sur le vrai Kloud' : 'Démonstration · données fictives'} ·{' '}
              <button type="button" className="bascule-mode" onClick={() => switchMode(REAL ? 'demo' : 'kloud')}>{REAL ? 'passer en démo' : 'passer sur le vrai Kloud'}</button>
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
