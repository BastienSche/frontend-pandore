import { pickedGenres } from './genres.js';

/** Les prix de l'API sont en centimes. Libellés repris du front actuel (src/lib/pricing.js). */
// Écriture française : virgule décimale et espace fine insécable avant le symbole (« 1,50 € »).
export const euros = (cents) => {
  const n = Number(cents || 0);
  return `${(Number.isFinite(n) ? n / 100 : 0).toFixed(2).replace('.', ',')}\u202f€`;
};

/** Montant court : sans « ,00 » quand il tombe rond (« 2 € », « 1,50 € »). */
export const eurosShort = (cents) => euros(cents).replace(/,00(?=\u202f€)/, '');

/** Le prix pour une carte, le plus court possible : « 2 € », « Gratuit », « Prix libre », « Libre dès 1 € ». */
export function priceShort(item) {
  if (item?.is_free_price) {
    const min = Number(item.min_price);
    return min > 0 ? `Libre dès ${eurosShort(min)}` : 'Prix libre';
  }
  return Number(item?.price) > 0 ? eurosShort(item.price) : 'Gratuit';
}

/** Le prix en quelques mots : « 1,50 € », « Gratuit », « Libre dès 1,00 € ». */
export function priceLabel(item) {
  if (item?.is_free_price) {
    const min = Number(item.min_price);
    return min > 0 ? `Libre dès ${euros(min)}` : 'Prix libre';
  }
  return Number(item?.price) > 0 ? euros(item.price) : 'Gratuit';
}

export function clock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const count = (n) => new Intl.NumberFormat('fr-FR').format(Number(n) || 0);

/** « Hip-hop, Rap » ou « Electronic / House » → étiquettes. */
/** Les genres d'un titre, ramenés aux libellés de la liste de Kloud (voir lib/genres.js). */
export function genreTags(raw) {
  return pickedGenres(raw);
}

export function hash(value) {
  const s = String(value || 'kloud');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const albumTrackCount = (album) => (Array.isArray(album?.track_ids) ? album.track_ids.filter(Boolean).length : Number(album?.track_count) || 0);

export const previewWindow = (track) => ({
  start: Number(track?.preview_start_time ?? track?.preview_start_sec ?? 0) || 0,
  length: Number(track?.preview_duration ?? track?.preview_duration_sec ?? 15) || 15,
});

/** « 12,50 » ou « 12.5 » saisi par l'utilisateur → centimes. */
export const toCents = (value) => Math.max(0, Math.round(parseFloat(String(value).replace(',', '.')) * 100) || 0);
export const shortDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
export const fullDate = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Les titres d'un album partagent la pochette de l'album. */
export const coverId = (item) => (item?.track_id ? item.album_id || item.track_id : item?.album_id || item?.playlist_id || 'kloud');

/** Durée cumulée en clair : « 42 s », « 18 min », « 3 h 05 ». */
export function longTime(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  return `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`;
}
/** Part en pourcentage, avec une décimale sous 10 %. */
export const percent = (part, whole) => (whole > 0 ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0).replace('.', ',')} %` : '—');
/** Les quatre cas de prix d'un titre ou d'un album. */
export const priceMode = (item) => (item?.is_free_price ? (Number(item.min_price) > 0 ? 'libre-min' : 'libre') : Number(item?.price) > 0 ? 'fixe' : 'gratuit');
export const MIX = { maquette: 'Maquette', mixed: 'Mixé', mastered: 'Masterisé' };
export const AVAILABILITY = { exclusive: 'Exclusivité Kloud', all_platforms: 'Disponible sur toutes les plateformes' };
