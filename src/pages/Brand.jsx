/** Planche de marque : les logos régénérés, leurs fichiers, et les règles de la direction artistique. */
import { usePage } from '../lib/page.js';

const FILES = [
  ['kloud-logo', 'Logo principal', 'Le nuage en courbes de niveau, le mot au centre.', true],
  ['kloud-horizontal', 'Version horizontale', 'Navigation, signatures, en-têtes.', true],
  ['kloud-symbole', 'Symbole', 'Quand le nom est déjà présent à côté.', true],
  ['kloud-mot', 'Mot seul', 'Unbounded 800, converti en tracés.', true],
  ['kloud-contours', 'Mot et ses contours', 'Grands formats, pied de page.', false],
  ['kloud-icone', 'Icône', 'Favicon et icône d’application.', false],
];
const COLORS = [['Nuit', '#0c0907'], ['Encre', '#241B13'], ['Os', '#F7EFE2'], ['Ambre', '#FFB23E'], ['Braise', '#F0372B'], ['Orange', '#FF6A2B']];

export default function Brand() {
  usePage('Logos');
  return (
    <main className="page wrap marque">
      <header className="page-tete">
        <span className="mono">Identité</span>
        <h1>Logos</h1>
        <p>Tous les fichiers sortent d’un seul script, <code>npm run brand</code>, à partir de la forme du nuage et du mot « Kloud » en tracés. Aucun ne dépend d’une police installée.</p>
      </header>

      <div className="logos">
        {FILES.map(([name, title, note, light]) => (
          <article key={name} className="logo-carte">
            <div className="logo-fond"><img src={`/brand/${name}.svg`} alt={title} /></div>
            {light && <div className="logo-fond clair"><img src={`/brand/${name}-nuit.svg`} alt={`${title}, fond clair`} /></div>}
            <div className="logo-txt">
              <b>{title}</b>
              <span>{note}</span>
              <p className="mono">
                <a href={`/brand/${name}.svg`} download>SVG</a>
                {light && <a href={`/brand/${name}-nuit.svg`} download>SVG fond clair</a>}
                {name === 'kloud-logo' && <a href="/brand/kloud-logo.png" download>PNG</a>}
              </p>
            </div>
          </article>
        ))}
        <article className="logo-carte large">
          <div className="logo-fond"><img src="/brand/kloud-og.png" alt="Image de partage" /></div>
          <div className="logo-txt">
            <b>Image de partage</b>
            <span>1200 × 630, pour les aperçus de liens.</span>
            <p className="mono"><a href="/brand/kloud-og.png" download>PNG</a></p>
          </div>
        </article>
      </div>

      <section className="suite regles">
        <div>
          <h2 className="mono">Couleur</h2>
          <div className="nuancier">
            {COLORS.map(([n, c]) => <div key={n}><i style={{ background: c }} />{n} {c}</div>)}
          </div>
          <p>Ambre et braise teintent les deux bords des anneaux et ne servent qu’aux tracés. L’orange est réservé à ce qui s’achète et à ce qui t’appartient.</p>
        </div>
        <div>
          <h2 className="mono">Typographie</h2>
          <p className="spec-d">Garde-la.</p>
          <p>Unbounded pour les titres, Instrument Sans pour le texte.</p>
          <p className="spec-m">Libre dès 2,00 € · 0:30</p>
          <p>DM Mono pour tout ce qui se compte.</p>
        </div>
        <div>
          <h2 className="mono">Usage</h2>
          <ul>
            <li>Garder autour du logo un espace libre égal à la hauteur du « K ».</li>
            <li>Sur fond clair, utiliser les versions « fond clair ».</li>
            <li>Ne pas recolorer les anneaux, ne pas déformer le nuage.</li>
            <li>En dessous de 24 px de haut, utiliser l’icône à trois anneaux.</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
