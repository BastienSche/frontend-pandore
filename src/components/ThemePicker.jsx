/** Le choix de la palette : même site, mêmes formes, autres couleurs. */
import { useEffect, useRef, useState } from 'react';
import { THEME_ID, THEMES, switchTheme } from '../lib/theme.js';

/** `inline` : posé dans le menu du téléphone, en rangée de pastilles, au lieu de flotter sur la page. */
export default function ThemePicker({ inline = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const swatch = (t) => ({ background: `conic-gradient(from 200deg, ${t.ambre}, ${t.braise}, ${t.accent}, ${t.ambre})`, boxShadow: `inset 0 0 0 5px ${t.nuit}` });
  if (inline) {
    return (
      <div className="palettes-ligne">
        <p className="mono">Palette · {THEMES[THEME_ID].label}</p>
        <div>
          {Object.entries(THEMES).map(([id, t]) => (
            <button key={id} type="button" aria-pressed={id === THEME_ID} aria-label={`${t.label} : ${t.note}`} onClick={() => id !== THEME_ID && switchTheme(id)}>
              <i style={swatch(t)} />
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="palettes" ref={ref}>
      {open && (
        <div className="palettes-menu" role="dialog" aria-label="Palette de couleurs">
          <p className="mono">Palette</p>
          {Object.entries(THEMES).map(([id, t]) => (
            <button key={id} type="button" aria-pressed={id === THEME_ID} onClick={() => id !== THEME_ID && switchTheme(id)}>
              <i style={swatch(t)} />
              <span><b>{t.label}</b><small>{t.note}</small></span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="palettes-bouton" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Changer de palette">
        <i style={swatch(THEMES[THEME_ID])} />
        <span>{THEMES[THEME_ID].label}</span>
      </button>
    </div>
  );
}
