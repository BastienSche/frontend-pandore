import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './Icons.jsx';

/** `sticky` : un clic à côté ne ferme pas (parcours en plusieurs étapes, où l'on ne veut pas fermer par mégarde). */
export default function Modal({ title, onClose, children, wide = false, sticky = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Rendue directement dans <body> : elle passe au-dessus de la navigation et du lecteur.
  return createPortal(
    <div className="voile" onMouseDown={(e) => !sticky && e.target === e.currentTarget && onClose()}>
      <div className={`modale ${wide ? 'large' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="rond" onClick={onClose} aria-label="Fermer">
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
