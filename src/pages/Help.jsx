import { Link } from 'react-router-dom';
import { usePage } from '../lib/page.js';

/** FAQ : questions et réponses reprises de la page Aide actuelle. */
const FAQ = [
  ['Kloud, c’est du streaming ?', 'Non. Tu découvres avec des extraits, tu achètes ce que tu veux garder, et ça reste dans ta bibliothèque. L’idée c’est la propriété, pas l’abonnement.'],
  ['Je n’ai pas reçu l’e-mail de réinitialisation de mot de passe', 'Vérifie les spams. L’envoi dépend de la config mail du serveur. Si rien n’arrive, écris à support@kloud-music.fr avec l’adresse du compte.'],
  ['J’ai payé mais le titre n’est pas dans Bibliothèque', 'Attends quelques secondes puis recharge la page Bibliothèque. Si Stripe a bien débité, le statut de session doit créditer le compte. Contacte-nous avec l’e-mail d’achat et le nom du titre.'],
  ['Preview vs fichier complet', 'Sans achat tu entends un extrait. Après achat (ou titre gratuit ajouté), le fichier complet est dans Bibliothèque, avec téléchargement quand il est proposé.'],
  ['Je veux vendre ma musique', 'Connecte-toi, passe en mode Artiste (une fois le pseudo choisi), publie un titre depuis le dashboard. Les acheteurs paient Kloud ; ta part va en cagnotte. Le retrait se fait via Stripe Connect à partir du seuil affiché (10 € par défaut).'],
  ['Google / connexion', 'Le bouton Google n’apparaît comme disponible que si l’équipe a renseigné Client ID et secret. Sinon, inscris-toi avec e-mail et mot de passe.'],
  ['Mes données, mes cookies', 'Les pages Confidentialité et Cookies expliquent ce qui est collecté. Tu peux refuser la mesure d’audience dans le bandeau cookies.'],
];

export default function Help() {
  usePage('Aide');
  return (
    <main className="page wrap etroit">
      <header className="page-tete">
        <span className="mono">Aide</span>
        <h1>Questions fréquentes</h1>
      </header>
      <div className="faq">
        {FAQ.map(([q, a]) => (
          <details key={q} data-rv>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
      <p className="apres">
        Pas trouvé ? <Link to="/contact">Contacte-nous</Link>, ou lis les pages <Link to="/confidentialite">Confidentialité</Link> et <Link to="/cookies">Cookies</Link>.
      </p>
    </main>
  );
}
