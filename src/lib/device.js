/**
 * Le profil de l'appareil, sans dépendre de three.js : l'accueil et Découvrir s'en servent pour choisir
 * entre la version 3D et la version légère avant même de télécharger la 3D.
 */
const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
/** Téléphone ou tablette : écran tactile, ou fenêtre étroite. */
export const MOBILE = Boolean(coarse) || (typeof window !== 'undefined' && window.innerWidth < 760);
/** Appareil modeste : téléphone, ou peu de cœurs ou de mémoire. */
export const LOW = MOBILE || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
/** Côté des images envoyées à la carte graphique. */
export const IMAGE_SIZE = LOW ? 256 : 512;
