import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import { LEGAL_PAGES, LEGAL_SECTIONS, LEGAL_UPDATED_AT, getLegalPage } from '../lib/legalContent.js';

/**
 * Textes légaux. `src/lib/legalContent.js` est la copie exacte du fichier du front actuel :
 * on ne réécrit pas le juridique, on ne change que la mise en page.
 */
export default function Legal({ slug: fixed }) {
  const params = useParams();
  const slug = fixed || params.slug;
  const page = slug ? getLegalPage(slug) : null;
  if (slug && !page) return <Navigate to="/legal" replace />;

  return (
    <main className="page wrap legal">
      <aside>
        <span className="mono">Informations légales</span>
        <nav aria-label="Documents légaux">
          {LEGAL_PAGES.map((p) => (
            <NavLink key={p.slug} to={p.path}>
              {p.title}
            </NavLink>
          ))}
        </nav>
        <p className="mono">Mise à jour : {LEGAL_UPDATED_AT}</p>
      </aside>
      {page ? (
        <article>
          <span className="mono">{page.kicker}</span>
          <h1>{page.title}</h1>
          {(LEGAL_SECTIONS[slug] || []).map((section) => (
            <section key={section.title} data-rv>
              <h2>{section.title}</h2>
              {section.body.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </section>
          ))}
          {slug === 'cookies' && <p className="note">Ton choix se modifie à tout moment dans <Link to="/settings?tab=privacy">Réglages → Confidentialité</Link>.</p>}
        </article>
      ) : (
        <article>
          <span className="mono">Kloud</span>
          <h1>Documents légaux</h1>
          <ul className="legal-liste">
            {LEGAL_PAGES.map((p) => (
              <li key={p.slug}>
                <Link to={p.path}>
                  <span className="mono">{p.kicker}</span>
                  <b>{p.title}</b>
                </Link>
              </li>
            ))}
          </ul>
        </article>
      )}
    </main>
  );
}
