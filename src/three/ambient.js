/**
 * Fond des pages intérieures : on est dans le tunnel. On y avance très lentement, la vue suit
 * le curseur, les anneaux réagissent au son, et à chaque changement de page on plonge d'un coup
 * vers l'avant (`warp`) avant de se poser.
 */
import * as THREE from 'three';
import { bend, createRings, fitCloud, showRings } from './journey.js';
import { MOBILE, governor, makeRenderer } from './quality.js';
import { THEME } from '../lib/theme.js';

const LOOP = 70; // on reboucle avant le bout du tunnel

export function createAmbient(canvas) {
  // Simple fond de page : définition plus basse, il passe derrière un voile.
  const renderer = makeRenderer(canvas, { max: MOBILE ? 1 : 1.5 });
  const regulate = governor(renderer, { min: 0.6 });
  let lastTime = 0;
  renderer.setClearColor(THEME.nuit, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  const rings = createRings();
  const cloud = new THREE.Group();
  cloud.add(rings.mesh);
  scene.add(cloud);
  rings.material.uniforms.uIntro.value = 1;
  rings.material.uniforms.uDive.value = 1;
  let scale = 1;

  function resize(width, height) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    scale = fitCloud(camera.aspect);
    cloud.scale.set(scale, scale, 1);
  }

  /** @param {{ time: number, travel: number, levels: Float32Array, warp?: number, pointer?: [number, number] }} f */
  function render(f) {
    rings.levels.set(f.levels);
    rings.material.uniforms.uTime.value = f.time;
    const warp = f.warp || 0;
    const [px, py] = f.pointer || [0, 0];
    const depth = 7 + (((f.travel % LOOP) + LOOP) % LOOP);
    const here = bend(depth).map((v) => v * scale);
    const ahead = bend(depth + 5).map((v) => v * scale);
    // En pleine plongée le champ s'ouvre : les anneaux filent sur les bords.
    camera.fov = 40 + warp * 26;
    camera.updateProjectionMatrix();
    camera.position.set(here[0] + px * 0.22, here[1] - py * 0.14, -depth);
    camera.lookAt(ahead[0] + px * 0.5, ahead[1] - py * 0.32, -depth - 5);
    camera.rotateZ(px * -0.04 + warp * 0.12);
    showRings(rings.mesh.geometry, depth - 1, depth + 14);
    regulate(f.time - lastTime);
    lastTime = f.time;
    renderer.render(scene, camera);
  }

  function dispose() {
    rings.mesh.geometry.dispose();
    rings.material.dispose();
    renderer.dispose();
  }

  return { resize, render, dispose };
}
