/**
 * La liste des genres de Kloud. Les artistes choisissent dans cette liste (jusqu'à trois par titre) au lieu
 * d'écrire le leur : les filtres de Découvrir restent propres et tiennent sans défiler.
 * Les genres déjà saisis à la main (« hip hop », « Electro »…) sont ramenés au libellé de la liste.
 */
export const GENRES = [
  'Rap',
  'Trap',
  'Drill',
  'R&B',
  'Soul',
  'Funk',
  'Pop',
  'Électro',
  'House',
  'Techno',
  'Drum & Bass',
  'Afro',
  'Amapiano',
  'Reggaeton',
  'Dancehall',
  'Reggae',
  'Rock',
  'Indé',
  'Metal',
  'Jazz',
  'Blues',
  'Classique',
  'Ambient',
  'Lo-fi',
  'Chanson',
  'Folk',
  'Musiques du monde',
  'Gospel',
  'Expérimental',
  'Bande originale',
];

export const MAX_GENRES = 3;

/** « Hip-Hop », « hip hop » et « hiphop » donnent la même clé. */
export const genreKey = (g) => String(g || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');

const ALIASES = {
  hiphop: 'Rap', rapfr: 'Rap', rnb: 'R&B', randb: 'R&B', electro: 'Électro', electronique: 'Électro', electronic: 'Électro', edm: 'Électro',
  dnb: 'Drum & Bass', drumandbass: 'Drum & Bass', drumnbass: 'Drum & Bass', afrobeat: 'Afro', afrobeats: 'Afro', afropop: 'Afro',
  inde: 'Indé', indie: 'Indé', indierock: 'Indé', lofi: 'Lo-fi', lofihiphop: 'Lo-fi', classical: 'Classique', world: 'Musiques du monde',
  musiquedumonde: 'Musiques du monde', variete: 'Chanson', chansonfrancaise: 'Chanson', ost: 'Bande originale', soundtrack: 'Bande originale',
  experimental: 'Expérimental', deephouse: 'House', techhouse: 'House', hardtechno: 'Techno', ukdrill: 'Drill', soulmusic: 'Soul',
};
const BY_KEY = new Map(GENRES.map((g) => [genreKey(g), g]));

/** Le libellé de la liste pour un genre saisi n'importe comment ; un genre inconnu est rendu tel quel. */
export function canonGenre(raw) {
  const k = genreKey(raw);
  return BY_KEY.get(k) || ALIASES[k] || String(raw || '').trim();
}

/** « Rap, Trap » → ['Rap', 'Trap'], ramenés à la liste et sans doublon. */
export function pickedGenres(raw) {
  const out = [];
  String(raw || '')
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((g) => {
      const c = canonGenre(g);
      if (!out.some((x) => genreKey(x) === genreKey(c))) out.push(c);
    });
  return out;
}
