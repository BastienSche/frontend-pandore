/**
 * Ce que les trois scènes 3D (accueil, Découvrir, fond des pages) partagent pour tenir sur tous les appareils :
 *
 * - le profil de l'appareil (téléphone, petite machine) pour régler la finesse dès le départ ;
 * - un régulateur qui baisse la définition quand les images arrivent trop lentement, et la remonte quand ça va ;
 * - un chargeur d'images qui réduit chaque pochette à une taille raisonnable avant de l'envoyer à la carte
 *   graphique (une pochette d'origine décodée peut peser 30 Mo en mémoire graphique) ;
 * - la reprise après une perte du contexte WebGL (fréquente sur téléphone quand l'onglet passe en arrière-plan).
 */
import * as THREE from 'three';

import { IMAGE_SIZE, LOW, MOBILE } from '../lib/device.js';

export { IMAGE_SIZE, LOW, MOBILE };
const DPR = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

/**
 * Un moteur de rendu réglé pour l'appareil. Sur un écran très dense, l'anticrénelage coûte cher et ne se voit
 * presque pas : on s'en passe sur téléphone.
 */
export function makeRenderer(canvas, { alpha = false, max = 2 } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha,
    antialias: !(MOBILE && DPR >= 2),
    powerPreference: LOW ? 'default' : 'high-performance',
    stencil: false,
  });
  const cap = Math.min(DPR, MOBILE ? Math.min(max, 1.5) : max);
  renderer.setPixelRatio(cap);
  renderer.userData = { cap };
  return renderer;
}

/**
 * Régulateur de définition. À appeler à chaque image avec la durée de l'image précédente (en secondes).
 * Sous 40 images par seconde pendant une seconde et demie, la définition baisse d'un cran ;
 * au-dessus de 55 pendant quatre secondes, elle remonte, sans dépasser le plafond de départ.
 */
export function governor(renderer, { min = MOBILE ? 0.75 : 1 } = {}) {
  const max = renderer.userData.cap || renderer.getPixelRatio();
  let ratio = renderer.getPixelRatio();
  let slow = 0;
  let fast = 0;
  return (dt) => {
    if (!(dt > 0) || dt > 0.2) return; // onglet caché, pause : la mesure ne veut rien dire
    if (dt > 1 / 40) {
      slow += dt;
      fast = 0;
    } else if (dt < 1 / 55) {
      fast += dt;
      slow = Math.max(0, slow - dt);
    }
    if (slow > 1.5 && ratio > min) {
      ratio = Math.max(min, ratio - 0.25);
      renderer.setPixelRatio(ratio);
      slow = 0;
    } else if (fast > 4 && ratio < max) {
      ratio = Math.min(max, ratio + 0.25);
      renderer.setPixelRatio(ratio);
      fast = 0;
    }
  };
}

/* ---------- images ---------- */

const queue = [];
let busy = 0;
const MAX_LOADS = LOW ? 4 : 6;
function pump() {
  while (busy < MAX_LOADS && queue.length) {
    const job = queue.shift();
    if (job.cancelled) continue;
    busy += 1;
    job.run(() => {
      busy -= 1;
      pump();
    });
  }
}

/**
 * Charge une image, la recadre au carré et la réduit à `size` pixels de côté.
 * Les images générées sur place (`data:`) passent devant les autres. Une erreur du serveur est retentée une fois.
 * @returns {{ promise: Promise<THREE.CanvasTexture|null>, cancel: () => void }}
 */
export function loadSquare(url, size = IMAGE_SIZE) {
  let job;
  const promise = new Promise((resolve) => {
    const attempt = (src, retry, done) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (job.cancelled) return (done(), resolve(null));
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const side = Math.min(img.naturalWidth, img.naturalHeight) || 1;
        const g = canvas.getContext('2d');
        g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.anisotropy = LOW ? 1 : 4;
        done();
        resolve(tex);
      };
      img.onerror = () => {
        if (retry && !job.cancelled) {
          done();
          setTimeout(() => {
            queue.push({ run: (d) => attempt(`${url}${url.includes('?') ? '&' : '?'}r=1`, false, d), cancelled: job.cancelled });
            pump();
          }, 3000);
          return;
        }
        done();
        resolve(null);
      };
      img.src = src;
    };
    job = { run: (done) => attempt(url, !url.startsWith('data:'), done), cancelled: false };
  });
  if (url.startsWith('data:')) queue.unshift(job);
  else queue.push(job);
  pump();
  return { promise, cancel: () => (job.cancelled = true) };
}

/* ---------- perte du contexte WebGL ---------- */

/**
 * Surveille la perte du contexte. `onLost` : arrêter de dessiner. `onRestored` : reconstruire la scène.
 * `onGiveUp` : le contexte n'est pas revenu au bout de quelques secondes (passer à la version sans 3D).
 */
export function watchContext(canvas, { onLost, onRestored, onGiveUp }) {
  let timer = 0;
  const lost = (e) => {
    e.preventDefault(); // indispensable pour que le navigateur tente de rendre le contexte
    onLost?.();
    timer = setTimeout(() => onGiveUp?.(), 5000);
  };
  const restored = () => {
    clearTimeout(timer);
    onRestored?.();
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  return () => {
    clearTimeout(timer);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
  };
}
