import { GENRES, MAX_GENRES, genreKey, pickedGenres } from '../lib/genres.js';

/**
 * Choix des genres dans la liste de Kloud : des puces à cocher, jusqu'à trois.
 * La valeur reste une chaîne « Rap, Trap » (le format du back). Un ancien genre saisi à la main et absent
 * de la liste reste affiché, pour pouvoir le retirer.
 */
export default function GenrePicker({ label = 'Genre', value, onChange, max = MAX_GENRES, hint }) {
  const picked = pickedGenres(value);
  const has = (g) => picked.some((x) => genreKey(x) === genreKey(g));
  const full = picked.length >= max;
  const toggle = (g) => onChange((has(g) ? picked.filter((x) => genreKey(x) !== genreKey(g)) : full ? picked : [...picked, g]).join(', '));
  const extra = picked.filter((g) => !GENRES.some((x) => genreKey(x) === genreKey(g)));
  return (
    <fieldset className="champ-bloc genres-choix">
      <legend>
        <span>{label}</span>
        <small className="mono">{picked.length} / {max}</small>
      </legend>
      <div className="puces">
        {[...GENRES, ...extra].map((g) => (
          <button key={g} type="button" aria-pressed={has(g)} disabled={!has(g) && full} onClick={() => toggle(g)}>
            {g}
          </button>
        ))}
      </div>
      <small className="aide">{hint || (full ? `C’est le maximum : retire un genre pour en choisir un autre.` : `Jusqu’à ${max} genres. Le premier est le genre principal.`)}</small>
    </fieldset>
  );
}
