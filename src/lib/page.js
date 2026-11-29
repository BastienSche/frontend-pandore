/** Titre de l'onglet et description de la page, remis à leur valeur d'origine en quittant l'écran. */
import { useEffect } from 'react';

const BASE = 'Kloud';
const meta = () => document.querySelector('meta[name="description"]');
const first = { description: null };

export function usePage(title, description) {
  useEffect(() => {
    if (first.description === null) first.description = meta()?.getAttribute('content') || '';
    document.title = title ? `${title} · ${BASE}` : BASE;
    if (description) meta()?.setAttribute('content', String(description).slice(0, 200));
    return () => {
      document.title = BASE;
      meta()?.setAttribute('content', first.description);
    };
  }, [title, description]);
}

/** Adresse publique du site officiel : c'est elle qu'on partage avec les vraies données. */
export const PUBLIC_SITE = (import.meta.env.VITE_PUBLIC_URL || 'https://kloud-music.fr').replace(/\/$/, '');

/** Mélange une liste sans toucher à l'originale. */
export function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Taille de fichier lisible : « 812 Ko », « 3,4 Go ». */
export function bytes(n) {
  const v = Number(n) || 0;
  const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
  const i = v > 0 ? Math.min(units.length - 1, Math.floor(Math.log(v) / Math.log(1024))) : 0;
  return `${(v / 1024 ** i).toFixed(i > 1 ? 1 : 0).replace('.', ',')} ${units[i]}`;
}
