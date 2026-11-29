/**
 * Les graphiques et chiffres des tableaux de bord. Tout est en HTML et CSS : largeur fluide, lisible au clavier.
 * Une seule teinte par graphique (la grandeur se lit à la longueur, pas à la couleur) ; les parts d'un tout
 * suivent une rampe du clair au sombre et sont toujours nommées à côté.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { clock } from '../lib/format.js';
import { Rolling } from '../motion/Motion.jsx';

/** Rampe des parts d'un tout, du clair au sombre ; la dernière teinte sert au reste (« Autres »). */
const RAMP = ['var(--os)', 'var(--ambre)', 'var(--accent)', 'var(--braise)', 'var(--brume)'];

/** Colonnes dans le temps. La valeur du jour survolé s'affiche au-dessus. */
export function Bars({ data, value, label, format = String, height = 120, color = 'var(--accent)' }) {
  const [at, setAt] = useState(-1);
  const max = Math.max(1, ...data.map(value));
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(data.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * data.length))));
  };
  return (
    <div className="barres-cadre">
      <p className="barres-bulle mono" aria-hidden={at < 0}>{at >= 0 ? <><b>{format(value(data[at]))}</b> {label(data[at])}</> : <>max. {format(max)}</>}</p>
      <div className="barres" style={{ height, gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }} role="img" aria-label={`${data.length} jours, maximum ${format(max)}`} onPointerMove={pick} onPointerLeave={() => setAt(-1)}>
        {data.map((d, i) => (
          <i key={i} className={i === at ? 'vise' : ''} style={{ height: `${Math.max(2, (value(d) / max) * 100)}%`, background: color, '--i': i }} />
        ))}
      </div>
      <p className="barres-axe mono"><span>{label(data[0])}</span><span>{label(data[data.length - 1])}</span></p>
    </div>
  );
}

/** Un chiffre clé. `delta` : { text, up } pour la tendance, toujours écrite en toutes lettres. */
export function Stat({ label, value, note, delta, to }) {
  const body = (
    <>
      <span className="mono">{label}</span>
      <b><Rolling text={value} /></b>
      {delta && <em className={delta.up ? 'hausse' : 'baisse'}>{delta.up ? '▲' : '▼'} {delta.text}</em>}
      {note && <small>{note}</small>}
    </>
  );
  return to ? <Link className="stat lien" to={to} data-tilt data-rv>{body}</Link> : <div className="stat" data-tilt data-rv>{body}</div>;
}

/** Une valeur face à un seuil. */
export function Meter({ value, max, label, format = String }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="jauge" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-label={label}>
      <div><i style={{ width: `${ratio * 100}%` }} /></div>
      <p className="mono"><span>{format(value)}</span><span>{format(max)}</span></p>
    </div>
  );
}

/**
 * Classement en barres horizontales, le plus grand en tête. `rows` : [{ key, label, value, sub?, to? }].
 */
export function Ranked({ rows, format = String, empty = 'Rien à montrer pour l’instant.' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="aide">{empty}</p>;
  return (
    <ol className="rangs">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="rangs-nom">{r.to ? <Link to={r.to}>{r.label}</Link> : r.label}{r.sub && <small>{r.sub}</small>}</span>
          <b>{format(r.value)}</b>
          <i style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%` }} />
        </li>
      ))}
    </ol>
  );
}

/** Les parts d'un tout : une barre fine, et la liste qui nomme chaque part avec son chiffre. Six parts au plus. */
export function Segments({ parts, format = String, total, share = true }) {
  const shown = parts.filter((p) => p.value > 0);
  const sum = total ?? shown.reduce((n, p) => n + p.value, 0);
  if (!sum) return <p className="aide">Rien à répartir pour l’instant.</p>;
  const tone = (i, p) => (p.rest ? RAMP[4] : RAMP[Math.min(3, i)]);
  return (
    <div className={`parts ${share ? '' : 'sans-part'}`}>
      <div className="parts-barre" aria-hidden="true">{shown.map((p, i) => <i key={p.label} style={{ flexGrow: p.value, background: tone(i, p) }} />)}</div>
      <ul>
        {shown.map((p, i) => (
          <li key={p.label}>
            <i style={{ background: tone(i, p) }} />
            <span>{p.label}{p.sub && <small>{p.sub}</small>}</span>
            <b>{format(p.value)}</b>
            {share && <em>{Math.round((p.value / sum) * 100)} %</em>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Du son à la vente : chaque étape rapportée à la première. */
export function Funnel({ steps, format = String, of = 'du total' }) {
  const first = steps[0]?.value || 0;
  const share = (v) => (first > 0 ? `${((v / first) * 100).toFixed(v / first < 0.1 ? 1 : 0).replace('.', ',')} % ${of}` : '—');
  return (
    <ol className="entonnoir">
      {steps.map((s, i) => (
        <li key={s.label}>
          <span className="mono">{s.label}</span>
          <b>{format(s.value)}</b>
          <em>{i === 0 ? s.note || '' : share(s.value)}</em>
          <i style={{ width: `${Math.max(1.5, first > 0 ? Math.min(100, (s.value / first) * 100) : 0)}%` }} />
        </li>
      ))}
    </ol>
  );
}

/**
 * Tableau triable. `columns` : [{ key, label, value(row), render?(row), num?, bar? }].
 * Une colonne `bar` trace sous le chiffre un trait à l'échelle de la plus grande valeur.
 */
export function SortTable({ columns, rows, initial, rowKey, empty = 'Rien à montrer pour l’instant.' }) {
  const [sort, setSort] = useState(initial || [columns[0].key, -1]);
  const col = columns.find((c) => c.key === sort[0]) || columns[0];
  const sorted = [...rows].sort((a, b) => {
    const x = col.value(a);
    const y = col.value(b);
    return (typeof x === 'string' ? x.localeCompare(String(y), 'fr') : x - y) * sort[1];
  });
  const maxOf = Object.fromEntries(columns.filter((c) => c.bar).map((c) => [c.key, Math.max(1, ...rows.map((r) => c.value(r)))]));
  if (!rows.length) return <p className="aide">{empty}</p>;
  return (
    <div className="table-wrap">
      <table className="table triable">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.num ? 'num' : ''} aria-sort={sort[0] === c.key ? (sort[1] > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => setSort([c.key, sort[0] === c.key ? -sort[1] : c.num ? -1 : 1])}>{c.label}<i aria-hidden="true">{sort[0] === c.key ? (sort[1] > 0 ? '↑' : '↓') : ''}</i></button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key} className={c.num ? 'num' : ''}>
                  {c.render ? c.render(r) : c.value(r)}
                  {c.bar && <i className="trait" style={{ width: `${(c.value(r) / maxOf[c.key]) * 100}%` }} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Où tombe l'extrait dans le titre. Sans durée connue, on montre seulement ses bornes. */
export function Extract({ start, length, total }) {
  const end = start + length;
  const whole = total > 0 ? Math.max(total, end) : 0;
  return (
    <div className="extrait">
      {whole > 0 && <div className="extrait-piste" aria-hidden="true"><i style={{ left: `${(start / whole) * 100}%`, width: `${Math.max(1.5, (length / whole) * 100)}%` }} /></div>}
      <p className="mono"><span>Extrait de {clock(start)} à {clock(end)}</span>{whole > 0 && <span>sur {clock(whole)}</span>}</p>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="onglets" role="tablist">
      {tabs.map(([id, label, n]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}>{label}{n != null && <span>{n}</span>}</button>
      ))}
    </div>
  );
}

export function Toggle({ label, note, checked, onChange }) {
  return (
    <label className="bascule">
      <span><b>{label}</b>{note && <small>{note}</small>}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}
