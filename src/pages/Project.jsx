/**
 * « Le projet » : l'histoire de Kloud en cinq chapitres, du jour où une playlist s'éteint jusqu'à l'invitation.
 * Les chapitres s'animent en entrant à l'écran (data-rv) ; un fil relie les chapitres le long de la page.
 */
import { Link } from 'react-router-dom';
import { Symbol } from '../components/Logo.jsx';
import { usePage } from '../lib/page.js';
import { useAuth } from '../state/auth.jsx';

const GREYED = ['Nuit claire', 'Le quai', 'Mistral', 'Été 19', 'Sans toi', 'Corniche', 'Rêve bleu', 'Les Goudes', 'Minuit pile', 'Sud'];
const STEPS = [
  ['Écouter', 'Des extraits, librement. On explore sans payer, sans compte.'],
  ['Acheter', 'Une fois, au prix choisi par l’artiste. Parfois gratuit, parfois libre.'],
  ['Garder', 'Le fichier original, dans ta bibliothèque. Pour toujours.'],
];
const VALUES = [
  ['Propriété', 'Ce que tu achètes, tu le gardes.'],
  ['Clarté', 'Un geste, un résultat. Pas de détour.'],
  ['Esthétique', 'Simple et beau, sans faire semblant.'],
];

export default function Project() {
  usePage('Le projet');
  const { user } = useAuth();
  return (
    <main className="histoire">
      <header className="histoire-une wrap">
        <div className="histoire-signe" data-pulse aria-hidden="true">
          <Symbol />
        </div>
        <span className="mono">Le projet · né à Marseille</span>
        <h1>
          Une histoire de musique <em>qu’on garde.</em>
        </h1>
        <p>Kloud est né d’une frustration simple, et d’une envie : que la musique qu’on aime nous appartienne vraiment, et que ceux qui la font en vivent mieux.</p>
        <span className="histoire-descends mono" aria-hidden="true">L’histoire ↓</span>
      </header>

      <div className="histoire-fil wrap">
        <section className="chapitre" data-rv>
          <span className="chapitre-num mono">Chapitre 1</span>
          <h2>Le jour où la playlist s’est éteinte.</h2>
          <p>Un abonnement qu’on arrête, et des années d’écoute deviennent grises. Les morceaux sont toujours là, mais plus à nous. On a trouvé ça absurde.</p>
          <ul className="grises" aria-label="Des titres devenus indisponibles">
            {GREYED.map((t, i) => (
              <li key={t} style={{ '--i': i }}>{t}</li>
            ))}
          </ul>
        </section>

        <section className="chapitre" data-rv>
          <span className="chapitre-num mono">Chapitre 2</span>
          <h2>Alors on a remis les choses dans l’ordre.</h2>
          <p>Le streaming est parfait pour découvrir. Pour garder, il faut posséder. Kloud tient en trois gestes.</p>
          <ol className="trois-gestes">
            {STEPS.map(([title, text], i) => (
              <li key={title} style={{ '--i': i }}>
                <b>{title}</b>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="chapitre" data-rv>
          <span className="chapitre-num mono">Chapitre 3</span>
          <h2>Un euro dépensé, 95 centimes pour l’artiste.</h2>
          <p>C’est l’artiste qui fixe son prix. Kloud prend 5 % pour faire tourner la maison, le reste lui revient. Pas de calcul opaque au nombre d’écoutes.</p>
          <div className="partage" role="img" aria-label="Sur un euro, 95 centimes pour l’artiste et 5 centimes pour Kloud">
            <div className="partage-barre"><i /></div>
            <div className="partage-legende">
              <span><b>95 %</b> pour l’artiste</span>
              <span><b>5 %</b> pour Kloud</span>
            </div>
          </div>
        </section>

        <section className="chapitre" data-rv>
          <span className="chapitre-num mono">Chapitre 4</span>
          <h2>Fait à Marseille.</h2>
          <p>Ici, ça se voit quand c’est faux et ça se sent quand c’est bon. On a gardé cette règle pour le produit : pas d’habillage inutile, pas de promesse floue. Du concret, et du style.</p>
          <dl className="valeurs">
            {VALUES.map(([k, v], i) => (
              <div key={k} style={{ '--i': i }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="chapitre chapitre-fin" data-rv>
          <span className="chapitre-num mono">Chapitre 5</span>
          <h2>La suite s’écrit avec toi.</h2>
          <p>Écoute, garde ce que tu aimes, ou publie ta musique à ton prix.</p>
          <div className="ctas">
            <Link className="pill plein" to="/browse">Explorer le catalogue</Link>
            <Link className="pill accent" to={user?.role === 'artist' ? '/artist-dashboard' : '/register?artiste=1'}>Je suis artiste</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
