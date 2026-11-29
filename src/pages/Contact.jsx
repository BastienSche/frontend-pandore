import { Link } from 'react-router-dom';
import { LEGAL_CONTACT_EMAIL } from '../lib/legalContent.js';
import Feedback from '../components/Feedback.jsx';
import { usePage } from '../lib/page.js';

export default function Contact() {
  usePage('Contact');
  return (
    <main className="page wrap etroit">
      <header className="page-tete">
        <span className="mono">Contact</span>
        <h1>Écris-nous.</h1>
        <p>Une question d’achat, un fichier qui ne se lance pas, un compte artiste : écris-nous. Pour un bug précis, une capture aide beaucoup.</p>
      </header>
      <div className="adresse"><span>{LEGAL_CONTACT_EMAIL}</span></div>
      <Feedback />
      <p className="apres">FAQ : <Link to="/aide">page Aide</Link></p>
    </main>
  );
}
