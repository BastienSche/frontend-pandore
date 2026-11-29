import { Link } from 'react-router-dom';
import { Symbol } from '../components/Logo.jsx';

export function Missing({ what = 'Cette page' }) {
  return (
    <main className="page wrap">
      <div className="neant">
        <Symbol />
        <span className="mono">Introuvable</span>
        <h1>{what} n’existe pas, ou n’est plus en ligne.</h1>
        <Link className="pill fil" to="/browse">Retour au catalogue</Link>
      </div>
    </main>
  );
}

export default function NotFound() {
  return <Missing />;
}
