/**
 * Le client d'API. Deux façons de fonctionner, avec exactement les mêmes écrans :
 *
 *   kloud  le vrai back de Kloud (`src/api/remote.js`). Comptes, achats, dépôts : tout est réel.
 *   demo   le serveur local intégré (`src/api/server.js`). Aucun réseau, données inventées.
 *
 * Le mode par défaut vient de `VITE_API_MODE` (kloud si absent). Il se change depuis le pied de page ;
 * le choix est mémorisé dans le navigateur. Chaque mode a sa propre session : un jeton de démo
 * n'est jamais envoyé au vrai serveur.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRemote, remoteUrl } from '../api/remote.js';
import { ApiError, handle as local } from '../api/server.js';

export { ApiError };

const read = (key) => {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
};
const write = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // stockage indisponible : la session vit le temps de l'onglet
  }
};

const MODE_KEY = 'kloud_essais_mode';
const wanted = read(MODE_KEY) || import.meta.env.VITE_API_MODE || 'kloud';
export const MODE = wanted === 'demo' ? 'demo' : 'kloud';
export const REAL = MODE === 'kloud';
/**
 * Vrai quand le site est servi en ligne (dev.kloud-music.fr, kloud-music.fr…), faux sur cette machine.
 * En ligne : connexion Google active, liens partagés vers ce site, pochettes d'origine, pas de bascule démo.
 */
export const HOSTED = typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
/** Change de source de données et recharge l'app. */
export function switchMode(mode) {
  write(MODE_KEY, mode);
  window.location.assign(import.meta.env.BASE_URL || '/');
}

// Mêmes clés que le front officiel pour le vrai serveur ; clé à part pour la démo.
const TOKEN_KEY = REAL ? 'kloud_token' : 'kloud_demo_token';
const REFRESH_KEY = REAL ? 'kloud_refresh_token' : 'kloud_demo_refresh';
// Les sessions ouvertes avec l'ancien nom du site (clés `pandore_*`) restent valables.
let token = read(TOKEN_KEY) || (REAL ? read('pandore_token') : '');
let refresh = read(REFRESH_KEY) || (REAL ? read('pandore_refresh_token') : '');
export const getToken = () => token;
export function setToken(value, refreshToken) {
  token = value || '';
  write(TOKEN_KEY, token);
  if (refreshToken !== undefined || !token) {
    refresh = token ? refreshToken || '' : '';
    write(REFRESH_KEY, refresh);
  }
  bump();
}

/* Chaque écriture fait avancer ce compteur : les écrans qui lisent des données se rechargent seuls. */
let version = 0;
const listeners = new Set();
function bump() {
  version += 1;
  listeners.forEach((fn) => fn());
}
const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
/** Relit tout ce qui est à l'écran (rafraîchissement périodique d'un tableau de bord). */
export const reload = () => bump();

const remote = createRemote({
  getToken: () => token,
  getRefresh: () => refresh,
  onTokens: (t) => (t ? setToken(t.token, t.refresh_token ?? refresh) : setToken('')),
});

const clean = (params) => Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v != null && v !== ''));
async function transport(method, path, params, body) {
  if (REAL) return remote(method, path, { query: clean(params), body });
  await new Promise((r) => setTimeout(r, 0)); // toujours asynchrone, comme un vrai appel
  return local(method, path, { query: clean(params), body, token });
}
async function change(method, path, body, params) {
  const out = await transport(method, path, params, body);
  bump();
  return out;
}

export const api = {
  get: (path, params) => transport('GET', path, params),
  post: (path, body, params) => change('POST', path, body, params),
  put: (path, body, params) => change('PUT', path, body, params),
  patch: (path, body, params) => change('PATCH', path, body, params),
  del: (path, params) => change('DELETE', path, null, params),
};

/** Les listes arrivent en tableau nu ou enveloppées : on normalise. */
export function asList(data, key) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const k of [key, 'items', 'results', 'data']) if (k && Array.isArray(data[k])) return data[k];
  return [];
}

/**
 * Ne garde d'un artiste que ce qui s'affiche. Le vrai serveur renvoie le document utilisateur
 * presque entier (e-mail, identifiants Stripe) : rien de tout cela n'entre dans l'état de l'app.
 */
export function publicArtist(a) {
  if (!a) return null;
  return {
    user_id: a.user_id,
    artist_name: a.artist_name || a.name || 'Artiste',
    picture: a.picture || '',
    avatar_url: a.avatar_url || '',
    followers_count: Number(a.followers_count) || 0,
    bio: a.bio || '',
    links: Array.isArray(a.links) ? a.links : [],
    genres: Array.isArray(a.genres) ? a.genres : [],
    tracks: Array.isArray(a.tracks) ? a.tracks : [],
    albums: Array.isArray(a.albums) ? a.albums : [],
  };
}

/** Adresse d'une image ou d'un fichier renvoyé par le serveur. */
export const mediaUrl = (url) => (REAL ? remoteUrl(url) : url || '');
/**
 * Une pochette ou un avatar à la taille voulue. Sur le vrai back, les images d'origine pèsent plusieurs
 * mégaoctets : le serveur d'essais (vite.config.js) les réduit quand on ajoute `?w=`. Les autres adresses
 * (images générées, fichiers de démo) passent telles quelles.
 */
export function imageUrl(url, width = 512) {
  const full = mediaUrl(url);
  // Pochettes réduites : par le serveur d'essais local (vite.config.js, ?w=) ou, en ligne, par le nginx du front
  // (/miniatures/, voir nginx.conf ; il renvoie vers l'originale s'il ne sait pas la réduire).
  const id = REAL && full && !import.meta.env.VITE_API_URL ? /\/api\/files\/covers\/([A-Za-z0-9_-]{1,64})$/.exec(full)?.[1] : null;
  if (!id) return full;
  const w = width <= 128 ? 128 : width <= 256 ? 256 : width <= 512 ? 512 : 1024;
  return HOSTED ? `/miniatures/${w}/${id}` : `${full}?w=${w}`;
}

/**
 * Lecture déclarative. `path` à null = on n'appelle rien.
 * Se recharge après chaque écriture ; si la réponse n'a pas changé, l'objet renvoyé reste le même
 * (les écrans et la scène 3D ne se reconstruisent pas pour rien).
 * @returns {{ data: any, error: ApiError|null, loading: boolean }}
 */
export function useApi(path, params, select) {
  const v = useSyncExternalStore(subscribe, () => version);
  const key = path ? `${path}?${JSON.stringify(params || {})}` : null;
  const [state, setState] = useState({ key: null, data: null, error: null });
  const last = useRef({ key: null, json: '' });
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    api
      .get(path, params)
      .then((raw) => {
        if (!alive) return;
        const data = select ? select(raw) : raw;
        const json = JSON.stringify(data);
        if (last.current.key === key && last.current.json === json) return;
        last.current = { key, json };
        setState({ key, data, error: null });
      })
      .catch((error) => {
        if (!alive) return;
        // Une relecture qui échoue ne vide pas un écran déjà affiché.
        if (last.current.key === key && last.current.json) return;
        last.current = { key, json: '' };
        setState({ key, data: null, error });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, v]);
  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: Boolean(key) && !fresh };
}

/** Messages du serveur traduits pour l'écran. */
const FR = { 'Invalid credentials': 'E-mail ou mot de passe incorrect', 'Email already registered': 'Un compte existe déjà avec cette adresse', 'Already purchased': 'Tu as déjà ce contenu', 'Not authenticated': 'Connecte-toi pour continuer', 'Admin only': 'Réservé à l’équipe', 'Track not found': 'Titre introuvable', 'Album not found': 'Album introuvable', 'Artist not found': 'Artiste introuvable', 'Not found': 'Introuvable', 'Not authorized': 'Action non autorisée', 'Invalid token': 'Session expirée, reconnecte-toi', 'Token expired': 'Session expirée, reconnecte-toi', 'Only artists can upload audio': 'Réservé aux comptes artiste', 'Artist name required for artist role': 'Choisis un nom d’artiste', 'Empty file': 'Fichier vide' };
export const explain = (error) => FR[error?.message] || error?.message || 'Une erreur est survenue';
