/**
 * La « base de données » d'essais : un objet en mémoire, enregistré dans le navigateur.
 * Les fichiers (audio déposé par un artiste) vont dans IndexedDB, trop gros pour localStorage.
 */
import { seed } from './seed.js';

const KEY = 'kloud_essais_db_v2';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export let db = load() || seed();

// Plusieurs onglets ouverts : quand l'un enregistre, les autres reprennent ses données
// au lieu d'écraser son travail avec leur copie en mémoire.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      db = JSON.parse(e.newValue);
    } catch {
      // on garde la copie en mémoire
    }
  });
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // Stockage plein ou indisponible : l'app continue en mémoire.
  }
}

/** Remet les données de démonstration d'origine. */
export function resetDb() {
  db = seed();
  save();
}

export const uid = (prefix) => `${prefix}_${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
export const now = () => new Date().toISOString();
export const dayOf = (iso) => String(iso).slice(0, 10);
export const today = () => dayOf(now());

/* ---------- fichiers ---------- */
function files() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('kloud-essais-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('blobs');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, run) {
  const idb = await files();
  return new Promise((resolve, reject) => {
    const store = idb.transaction('blobs', mode).objectStore('blobs');
    const req = run(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const putFile = (key, blob) => tx('readwrite', (s) => s.put(blob, key));
export const getFile = (key) => tx('readonly', (s) => s.get(key));
