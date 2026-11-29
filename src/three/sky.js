/**
 * Le ciel de Découvrir : tout le catalogue flotte dans l'espace.
 *
 * Quatre formations, entre lesquelles les pochettes volent :
 *   - nuage    : elles dessinent le nuage Kloud, cerclé de ses ondes ;
 *   - groupes  : une constellation par genre ou par artiste ;
 *   - spirale  : dans l'ordre du tri, en hélice dans laquelle on s'enfonce.
 * On s'y déplace comme sur une carte (glisser, molette pour plonger vers le curseur), la vue s'incline
 * avec le curseur, et le son du titre en cours part de sa pochette en vague à travers toutes les autres.
 * Ce qui ne passe pas les filtres recule au loin, en poussière.
 */
import * as THREE from 'three';
import { cloudPoints, HALF_H, HALF_W, ORIGIN, SEG } from '../lib/cloud.js';
import { hash } from '../lib/format.js';
import { THEME, unit } from '../lib/theme.js';
import { IMAGE_SIZE, LOW, governor, makeRenderer } from './quality.js';

const FOV = 40;
const TAN = Math.tan((FOV * Math.PI) / 360);
const TAU = Math.PI * 2;
const GOLD = 2.399963;
const CELL = 1.3; // pas entre deux pochettes de côté 1
const HIST = 64;
const NEAR = 1 / (2 * TAN * 0.4); // au plus près, une pochette occupe 40 % de la hauteur
const SPIRAL = { step: 0.9, turn: 0.524, radius: 3.4, back: 3.6, lead: 5, size: 1.15 }; // lead : recul de la caméra devant le premier titre
const AMBER = unit(THEME.ambre);
const EMBER = unit(THEME.braise);
const ACCENT = unit(THEME.accent);
const CREAM = unit(THEME.os);

const vec = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;
const rnd = (id, k) => hash(`${id}:${k}`) / 4294967296;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const EDGE = cloudPoints(1, 0.3);
const AREA = Math.abs(EDGE.reduce((sum, p, i) => sum + p[0] * EDGE[(i + 1) % SEG][1] - EDGE[(i + 1) % SEG][0] * p[1], 0)) / 2;

/* ---------- formations ---------- */
/** Écarte les points trop proches : les pochettes ne se chevauchent pas. */
function relax(pts, min, rounds) {
  for (let r = 0; r < rounds; r += 1) {
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const dx = pts[j][0] - pts[i][0];
        const dy = pts[j][1] - pts[i][1];
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.001;
        const push = (min - d) / 2 / d;
        pts[i][0] -= dx * push;
        pts[i][1] -= dy * push;
        pts[j][0] += dx * push;
        pts[j][1] += dy * push;
      }
    }
  }
}

/**
 * Le nuage : graines de tournesol tirées dans la silhouette, le premier du tri au cœur.
 * `stretch` [sx, sy] adapte la silhouette à la place libre (plus haute sur un écran en hauteur), à surface égale.
 */
function layCloud(list, stretch = [1, 1]) {
  const n = list.length;
  const [sx, sy] = stretch;
  const s = Math.sqrt((n * CELL * CELL) / AREA) * 1.1;
  const pts = list.map((e, i) => {
    const k = Math.round((((i * GOLD) % TAU) / TAU) * SEG) % SEG;
    const rho = Math.sqrt((i + 0.5) / n) * 0.95;
    return [(ORIGIN[0] + (EDGE[k][0] - ORIGIN[0]) * rho) * s * sx, (ORIGIN[1] + (EDGE[k][1] - ORIGIN[1]) * rho) * s * sy, 0, rho];
  });
  relax(pts, CELL, 30);
  pts.forEach((p, i) => {
    p[2] = (rnd(list[i].id, 1) - 0.5) * 2.4 * (1 - p[3] * p[3] * 0.5) + (1 - p[3]) * 0.9;
  });
  return { pts, ring: s + 1.15, groups: [] };
}

/** Une constellation par groupe, les plus fournies au centre. */
function layGroups(list, groupOf) {
  const map = new Map();
  list.forEach((e, i) => {
    const g = groupOf(e.def) || { key: '', label: 'Autres' };
    if (!map.has(g.key)) map.set(g.key, { key: g.key, label: g.label, idx: [] });
    map.get(g.key).idx.push(i);
  });
  let groups = [...map.values()].sort((a, b) => b.idx.length - a.idx.length);
  if (groups.length > 7) {
    const rest = groups.slice(6);
    groups = [...groups.slice(0, 6), { key: '', label: 'Autres', idx: rest.flatMap((g) => g.idx) }];
  }
  const c = CELL / 1.72;
  const pts = new Array(list.length);
  const placed = [];
  groups.forEach((g, gi) => {
    const local = g.idx.map((_, j) => [Math.cos(j * GOLD) * c * Math.sqrt(j + 0.5), Math.sin(j * GOLD) * c * Math.sqrt(j + 0.5)]);
    relax(local, CELL * 0.98, 14);
    const r = Math.max(...local.map((p) => Math.hypot(p[0], p[1]))) + 0.75;
    let x = 0;
    let y = 0;
    if (placed.length) {
      // Premier emplacement libre le long d'une spirale aplatie : l'ensemble reste plus large que haut.
      for (let t = 1; t < 5000; t += 1) {
        x = Math.cos(t * 0.31) * t * 0.05 * 1.75;
        y = Math.sin(t * 0.31) * t * 0.05 * 0.72;
        if (placed.every((p) => Math.hypot(x - p.x, y - p.y) > r + p.r + 1.05)) break;
      }
    }
    const z = ((gi % 3) - 1) * 0.8;
    placed.push({ x, y, r });
    g.idx.forEach((i, j) => {
      pts[i] = [x + local[j][0], y + local[j][1], z + (rnd(list[i].id, 2) - 0.5) * 0.9];
    });
    Object.assign(g, { x, y: y + r + 0.05, z, count: g.idx.length });
  });
  return { pts, ring: 0, groups };
}

/** L'hélice : un titre par cran, dans l'ordre du tri. Elle s'aplatit sur les écrans étroits. */
function laySpiral(list, aspect) {
  const rx = clamp(TAN * aspect * 9 - 0.6, 1, SPIRAL.radius);
  const ry = SPIRAL.radius * (aspect < 1 ? 0.85 : 0.8);
  const pts = list.map((e, i) => [Math.cos(i * SPIRAL.turn + 0.6) * rx, Math.sin(i * SPIRAL.turn + 0.6) * ry, -i * SPIRAL.step]);
  return { pts, ring: 0, groups: [] };
}

/* ---------- matériaux ---------- */
const VERTEX = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`;
// Pochette ou avatar (uRound = .5 donne un disque). uDim l'éteint, uGlow allume son liseré.
const IMAGE = `
  precision highp float;
  uniform sampler2D uMap; uniform float uOpacity; uniform float uGlow; uniform float uRound; uniform float uLoaded; uniform float uDim;
  varying vec2 vUv;
  void main(){
    vec2 q = abs(vUv - .5) - (.5 - uRound);
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound;
    float aa = max(fwidth(d), .0005);
    vec3 c = mix(${vec(unit(THEME.encre2))}, texture2D(uMap, vUv).rgb, uLoaded);
    c = mix(c, vec3(dot(c, vec3(.3,.59,.11)))*${vec(unit(THEME.brume).map((v) => v * 0.7))}, uDim);
    float w = clamp(aa*3.5, .012, .05); // liseré de quelques pixels, quelle que soit la taille à l'écran
    c = mix(c, ${vec(ACCENT)}, smoothstep(-w - aa, -w + aa, d)*uGlow);
    gl_FragColor = vec4(c, (1. - smoothstep(-aa, aa, d))*uOpacity);
  }`;
const BAND_VERTEX = `attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`;
const BAND = `precision highp float; uniform float uOpacity; varying float vT; void main(){ gl_FragColor = vec4(mix(${vec(AMBER)}, ${vec(EMBER)}, vT), uOpacity); }`;
// Les étoiles : assez grosses pour se voir à toutes les distances, chacune scintille à son rythme,
// certaines tirent sur l'ambre. Elles glissent avec le curseur (la vue s'incline), les plus proches plus vite.
const DUST_VERTEX = `
  uniform float uZ; uniform float uScale; uniform float uTime; varying float vA; varying float vTint;
  void main(){
    vec3 p = position;
    p.z = uZ + 6. - mod(uZ + 6. - p.z, 60.);
    vec4 mv = modelViewMatrix*vec4(p, 1.);
    float seed = fract(sin(dot(position.xy, vec2(12.9898, 78.233)))*43758.5453);
    float depth = -mv.z;
    gl_PointSize = clamp(uScale*.06/depth, 2.2, 7.)*(.7 + .6*seed);
    float twinkle = .6 + .4*sin(uTime*(.5 + seed*1.5) + seed*40.);
    vA = smoothstep(60., 44., depth)*smoothstep(.8, 3., depth)*twinkle;
    vTint = step(.72, seed);
    gl_Position = projectionMatrix*mv;
  }`;
const DUST = `precision highp float; varying float vA; varying float vTint;
  void main(){
    float d = length(gl_PointCoord - .5);
    float a = pow(1. - smoothstep(0., .5, d), 1.8); // un cœur net et un léger halo
    gl_FragColor = vec4(mix(${vec(CREAM)}, ${vec(AMBER)}, vTint), a*.95*vA);
  }`;

/** Le contour du nuage en ruban, dégradé d'ambre à braise comme les anneaux de l'accueil. */
function ribbon(width) {
  const pts = cloudPoints(1, 0.25);
  const n = pts.length;
  const pos = new Float32Array((n + 1) * 6);
  const tone = new Float32Array((n + 1) * 2);
  const index = [];
  for (let i = 0; i <= n; i += 1) {
    const p = pts[i % n];
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    for (let s = 0; s < 2; s += 1) {
      const o = (s ? 0.5 : -0.5) * width;
      pos.set([p[0] + nx * o, p[1] + ny * o, 0], (i * 2 + s) * 3);
      tone[i * 2 + s] = (p[0] + HALF_W) / (2 * HALF_W);
    }
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(tone, 1));
  g.setIndex(index);
  return g;
}

const bandMaterial = (additive) =>
  new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 0 } }, vertexShader: BAND_VERTEX, fragmentShader: BAND, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });

const BLANK = new THREE.DataTexture(new Uint8Array([36, 27, 19, 255]), 1, 1);
BLANK.needsUpdate = true;

/**
 * Charge les images quelques-unes à la fois et les réduit : une pochette d'origine pèse plusieurs
 * mégaoctets une fois décodée, des centaines ne tiendraient pas en mémoire graphique.
 */
function createTextures(size) {
  const cache = new Map();
  const queue = [];
  let busy = 0;
  let dead = false;
  const pump = () => {
    while (!dead && busy < (LOW ? 4 : 6) && queue.length) {
      const entry = queue.shift();
      busy += 1;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      const settle = (tex) => {
        busy -= 1;
        entry.tex = tex;
        entry.done = true;
        entry.waiters.splice(0).forEach((fn) => fn(tex));
        pump();
      };
      img.onload = () => {
        if (dead) return;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.anisotropy = LOW ? 1 : 4;
        settle(tex);
      };
      // Erreur passagère du serveur : une seconde tentative, trois secondes plus tard, avant de garder l'empreinte.
      img.onerror = () => {
        if (dead) return;
        if (!entry.retried && !entry.url.startsWith('data:')) {
          entry.retried = true;
          setTimeout(() => {
            if (!dead) img.src = `${entry.url}${entry.url.includes('?') ? '&' : '?'}r=1`;
          }, 3000);
          return;
        }
        settle(null);
      };
      img.src = entry.url;
    }
  };
  return {
    get(url, fn) {
      let entry = cache.get(url);
      if (!entry) {
        entry = { url, tex: null, done: false, waiters: [] };
        cache.set(url, entry);
        // Les empreintes (images générées sur place) passent devant : elles s'affichent pendant que les vraies arrivent.
        if (url.startsWith('data:')) queue.unshift(entry);
        else queue.push(entry);
      }
      if (entry.done) fn(entry.tex);
      else entry.waiters.push(fn);
      pump();
    },
    dispose() {
      dead = true;
      cache.forEach((e) => e.tex?.dispose());
    },
  };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ still?: boolean }} options  still : pas de flottement ni de vol (mouvement réduit)
 */
export function createSky(canvas, { still = false } = {}) {
  const renderer = makeRenderer(canvas, { alpha: true });
  const regulate = governor(renderer);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  const plane = new THREE.PlaneGeometry(1, 1);
  const textures = createTextures(Math.min(320, IMAGE_SIZE));

  const items = new Map(); // id → entrée
  let order = []; // entrées actives, dans l'ordre du tri
  let pickables = [];
  let formation = 'nuage';
  let layout = { home: [0, 0], half: [4, 2], ring: 0, groups: [], length: 0, stretch: [1, 1] };
  let now = 0;
  let hoverId = null;
  let playingId = null;
  let rippleFrom = null;
  let started = false;
  const view = { w: 1, h: 1, top: 0, bottom: 0, left: 0, right: 0, focusFrac: 0.44, focusShift: [0, 0] };
  const cam = { x: 0, y: 0, tx: 0, ty: 0, dive: 0, diveTo: 0, travel: 0, travelTo: 0, focus: null, mix: 0, px: 0, py: 0, tilt: 0, lift: 0 };
  const focusPos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let focusDist = NEAR;

  /* --- décor : ondes du nuage, vagues du titre en cours, liens, poussière --- */
  const contourGeo = ribbon(0.007);
  const contours = [0, 1, 2].map((k) => {
    const mesh = new THREE.Mesh(contourGeo, bandMaterial(false));
    mesh.renderOrder = -2;
    mesh.userData = { k, opacity: [0.6, 0.34, 0.17][k], grow: [1, 1.1, 1.22][k] };
    scene.add(mesh);
    return mesh;
  });
  const waveGeo = ribbon(0.02);
  const waves = [0, 1, 2, 3].map((k) => {
    const mesh = new THREE.Mesh(waveGeo, bandMaterial(true));
    mesh.renderOrder = 5;
    mesh.userData.k = k;
    scene.add(mesh);
    return mesh;
  });
  let waveAlpha = 0;

  const LINKS = 96;
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINKS * 6), 3));
  const linkMat = new THREE.LineBasicMaterial({ color: new THREE.Color(...AMBER), transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const links = new THREE.LineSegments(linkGeo, linkMat);
  links.renderOrder = 4;
  links.frustumCulled = false;
  scene.add(links);

  const DUST_N = LOW ? 320 : 900;
  const dustPos = new Float32Array(DUST_N * 3);
  // Tirage régulier (mulberry32) : le hachage d'identifiants successifs donnait des valeurs corrélées,
  // et les étoiles s'alignaient sur une traînée au lieu de remplir le ciel.
  let seed = 0x6b10d;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < DUST_N; i += 1) dustPos.set([(rand() - 0.5) * 64, (rand() - 0.5) * 38, -rand() * 60], i * 3); // à peu près le champ de vue
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.ShaderMaterial({ uniforms: { uZ: { value: 0 }, uScale: { value: 1 }, uTime: { value: 0 } }, vertexShader: DUST_VERTEX, fragmentShader: DUST, transparent: true, depthTest: false, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.renderOrder = -3;
  dust.frustumCulled = false;
  scene.add(dust);

  /* --- cadrage --- */
  const aspect = () => view.w / view.h;
  /** Étirement du nuage pour épouser la place libre : le nuage est deux fois plus large que haut. */
  function stretchFor() {
    const free = Math.max(80, view.w - view.left - view.right) / Math.max(80, view.h - view.top - view.bottom);
    const st = clamp((HALF_W / HALF_H) * 0.85 / free, 1, 2.4);
    return [1 / Math.sqrt(st), Math.sqrt(st)];
  }
  const baseShift = () => [(view.left - view.right) / 2, (view.top - view.bottom) / 2];
  /** Distance d'où la formation tient dans la zone libre de l'écran. */
  function far() {
    const uw = Math.max(0.3, (view.w - view.left - view.right) / view.w);
    const uh = Math.max(0.3, (view.h - view.top - view.bottom) / view.h);
    // 8 % de marge : la vue s'incline un peu sous le curseur, et une pochette grossit au survol ou au son.
    return Math.max(layout.half[1] / (TAN * uh), layout.half[0] / (TAN * aspect() * uw), 7.5) * 1.08;
  }
  const distAt = (dive) => {
    const f = far();
    return f * (NEAR / f) ** dive;
  };
  /** La première vue montre toute la formation, sur tous les écrans : rien ne dépasse. */
  function startDive() {
    return 0;
  }
  function clampPan() {
    const d = distAt(cam.diveTo);
    const ax = Math.max(layout.half[0] * 0.12, layout.half[0] + 0.8 - TAN * aspect() * d * 0.75);
    const ay = Math.max(layout.half[1] * 0.12, layout.half[1] + 0.8 - TAN * d * 0.75);
    cam.tx = clamp(cam.tx, layout.home[0] - ax, layout.home[0] + ax);
    cam.ty = clamp(cam.ty, layout.home[1] - ay, layout.home[1] + ay);
  }
  function goHome(jump) {
    cam.tx = layout.home[0];
    cam.ty = layout.home[1];
    cam.diveTo = startDive();
    cam.travelTo = 0;
    if (jump) Object.assign(cam, { x: cam.tx, y: cam.ty, dive: cam.diveTo, travel: 0 });
  }

  function resize(width, height, insets = {}) {
    Object.assign(view, { w: width, h: height }, insets);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    dustMat.uniforms.uScale.value = (height * renderer.getPixelRatio()) / (2 * TAN);
    if (formation === 'spirale' && order.length) arrange(false);
    // Le nuage change de silhouette si la place libre change vraiment (rotation, lecteur qui apparaît…).
    else if (formation === 'nuage' && order.length && Math.abs(stretchFor()[1] - layout.stretch[1]) > 0.04) arrange(false);
    clampPan();
  }

  /* --- contenu --- */
  function add(def) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: BLANK }, uOpacity: { value: 0 }, uGlow: { value: 0 }, uRound: { value: def.round ? 0.5 : 0.085 }, uLoaded: { value: 0 }, uDim: { value: 0 } },
      vertexShader: VERTEX,
      fragmentShader: IMAGE,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(plane, mat);
    mesh.userData.id = def.id;
    mesh.visible = false;
    // On naît loin dans le fond : la première formation s'assemble en arrivant vers l'écran.
    const pos = new THREE.Vector3((rnd(def.id, 3) - 0.5) * 10, (rnd(def.id, 4) - 0.5) * 6, -55 - rnd(def.id, 5) * 40);
    const e = { id: def.id, def, mesh, mat, pos, from: pos.clone(), to: pos.clone(), t0: 0, dur: 0, arc: 0, moving: false, spin: rnd(def.id, 6) > 0.5 ? 1 : -1, phase: rnd(def.id, 7) * TAU, active: false, size: 0.6, sizeTo: 1, alpha: 0, glow: 0, dim: 0, hover: 0, delay: 0, loaded: 0, ready: false, gone: false };
    // L'empreinte d'abord (générée sur place, immédiate), puis la vraie image dès qu'elle est arrivée.
    let real = false;
    const set = (tex, isReal) => {
      if (e.gone || !tex || real) return;
      mat.uniforms.uMap.value = tex;
      e.ready = true;
      real = isReal;
    };
    if (def.fallback && def.fallback !== def.image) textures.get(def.fallback, (tex) => set(tex, false));
    textures.get(def.image, (tex) => set(tex, true));
    items.set(def.id, e);
    scene.add(mesh);
    return e;
  }

  function fly(e, to, delay, dur) {
    e.from.copy(e.pos);
    e.to.set(to[0], to[1], to[2]);
    const span = e.from.distanceTo(e.to);
    if (still || span < 0.01) {
      e.pos.copy(e.to);
      e.dur = 0;
      e.moving = true; // une image pour poser la pochette
      return;
    }
    e.t0 = now + delay;
    e.dur = dur;
    e.arc = e.spin * Math.min(1.8, span * 0.22);
    e.moving = true;
  }

  /** Calcule la formation et y envoie tout le monde. */
  function arrange(recentre = true) {
    const n = order.length;
    const stretch = formation === 'nuage' ? stretchFor() : [1, 1];
    const spec = !n ? { pts: [], ring: 0, groups: [] } : formation === 'spirale' ? laySpiral(order, aspect()) : formation === 'nuage' ? layCloud(order, stretch) : layGroups(order, groupOf);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    spec.pts.forEach((p) => {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    });
    if (!n) [x0, x1, y0, y1] = [-4, 4, -2, 2];
    const top = spec.groups.length ? 0.7 : 0; // place pour les noms des constellations
    layout = { home: [(x0 + x1) / 2, (y0 + y1 + top) / 2], half: [Math.max((x1 - x0) / 2 + 0.8, spec.ring * HALF_W * 1.24 * stretch[0]), Math.max((y1 - y0 + top) / 2 + 0.8, spec.ring * HALF_H * 1.24 * stretch[1])], ring: spec.ring, stretch, groups: spec.groups, length: Math.max(0, n - 1) * SPIRAL.step };
    const gap = Math.min(0.02, 0.7 / Math.max(1, n));
    order.forEach((e, i) => {
      e.sizeTo = formation === 'spirale' ? SPIRAL.size : 1;
      fly(e, spec.pts[i], i * gap, e.alpha < 0.05 ? 1.9 : 1.25);
    });
    // Les autres reculent loin derrière la formation, à l'intérieur de son cadre : en perspective, ils restent
    // dans l'écran (au lieu de s'éparpiller par-dessus l'en-tête).
    const spiral = formation === 'spirale';
    items.forEach((e) => {
      if (e.active || e.gone) return;
      const a = rnd(e.id, 8) * TAU;
      const r = Math.sqrt(rnd(e.id, 9));
      e.sizeTo = 0.6;
      fly(e, spiral ? [Math.cos(a) * (9 + r * 5), Math.sin(a) * (7 + r * 4), -rnd(e.id, 10) * (layout.length + 6)] : [layout.home[0] + Math.cos(a) * layout.half[0] * 0.8 * r, layout.home[1] + Math.sin(a) * layout.half[1] * 0.8 * r, -9 - rnd(e.id, 10) * 9], rnd(e.id, 11) * 0.3, 1.4);
    });
    ripple();
    if (recentre) goHome(!started);
    started = true;
  }

  /** Retard de la vague sonore : elle part du titre en cours (ou du centre) et traverse la formation. */
  function ripple() {
    const from = items.get(playingId);
    rippleFrom = from?.active ? from : null;
    const ox = rippleFrom ? rippleFrom.to.x : layout.home[0];
    const oy = rippleFrom ? rippleFrom.to.y : layout.home[1];
    const oz = rippleFrom ? rippleFrom.to.z : 0;
    order.forEach((e) => {
      e.delay = Math.min(HIST - 1, Math.round(Math.hypot(e.to.x - ox, e.to.y - oy, e.to.z - oz) * 2.4));
    });
  }

  let groupOf = () => null;
  /**
   * @param {{ list: Array<{id: string, image: string, fallback?: string, round?: boolean, artist?: string}>, active: string[], formation: string, groupOf?: Function }} next
   */
  function update(next) {
    const wanted = new Set(next.list.map((d) => d.id));
    items.forEach((e) => {
      if (!wanted.has(e.id)) e.gone = true;
    });
    next.list.forEach((def) => {
      const e = items.get(def.id);
      if (!e || e.gone) {
        if (e) drop(e);
        add(def);
      } else e.def = def;
    });
    items.forEach((e) => {
      e.active = false;
    });
    order = next.active.map((id) => items.get(id)).filter((e) => e && !e.gone);
    order.forEach((e) => {
      e.active = true;
    });
    pickables = order.map((e) => e.mesh);
    formation = next.formation;
    groupOf = next.groupOf || (() => null);
    if (cam.focus && !items.get(cam.focus)?.active) cam.focus = null;
    arrange(true);
    return layout.groups;
  }

  function drop(e) {
    scene.remove(e.mesh);
    e.mat.dispose();
    items.delete(e.id);
  }

  /* --- gestes --- */
  function pan(dx, dy) {
    cam.tilt = clamp(cam.tilt + dx * 0.0016, -0.5, 0.5);
    cam.lift = clamp(cam.lift + dy * 0.001, -0.3, 0.3);
    if (formation === 'spirale') {
      cam.travelTo = clamp(cam.travelTo - dx * 0.022, -1.5, layout.length + 0.5);
      return;
    }
    const k = (2 * TAN * distAt(cam.dive)) / view.h;
    cam.tx -= dx * k;
    cam.ty += dy * k;
    clampPan();
  }

  /** Plonge (amount > 0) vers le point visé. Renvoie false quand on est au bout : la page peut alors défiler. */
  function zoom(amount, px, py) {
    if (formation === 'spirale') {
      const next = clamp(cam.travelTo + amount * 9, -1.5, layout.length + 0.5);
      const moved = next !== cam.travelTo;
      cam.travelTo = next;
      return moved;
    }
    const next = clamp(cam.diveTo + amount, 0, 1);
    if (next === cam.diveTo) return false;
    const d0 = distAt(cam.diveTo);
    const d1 = distAt(next);
    const [sx, sy] = baseShift();
    const k = (2 * TAN * d0) / view.h;
    const wx = cam.tx + (px - view.w / 2 - sx) * k;
    const wy = cam.ty - (py - view.h / 2 - sy) * k;
    cam.tx = wx - (wx - cam.tx) * (d1 / d0);
    cam.ty = wy - (wy - cam.ty) * (d1 / d0);
    cam.diveTo = next;
    clampPan();
    return true;
  }

  function focus(id) {
    cam.focus = id && items.get(id)?.active ? id : null;
  }
  /** Quitte la mise au point en restant où l'on est (on reprend la main en glissant). */
  function release() {
    if (!cam.focus) return;
    cam.focus = null;
    if (formation === 'spirale') {
      cam.travel = cam.travelTo = clamp(SPIRAL.lead - focusDist - focusPos.z, -1.5, layout.length + 0.5);
    } else {
      const f = far();
      cam.dive = cam.diveTo = clamp(Math.log(Math.max(focusDist, NEAR) / f) / Math.log(NEAR / f), 0, 1);
      cam.x = cam.tx = focusPos.x;
      cam.y = cam.ty = focusPos.y;
      clampPan();
    }
    cam.mix = 0.0001; // on garde le décalage d'écran le temps de se recaler
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(px, py) {
    ndc.set((px / view.w) * 2 - 1, -(py / view.h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible);
    return hit ? hit.object.userData.id : null;
  }

  function project(x, y, z) {
    tmp.set(x, y, z).project(camera);
    return [(tmp.x * 0.5 + 0.5) * view.w, (-tmp.y * 0.5 + 0.5) * view.h, tmp.z > -1 && tmp.z < 1];
  }
  /** Position à l'écran du haut d'une pochette, pour y accrocher son étiquette. */
  function place(id) {
    const e = items.get(id);
    if (!e || !e.mesh.visible) return null;
    const s = e.mesh.scale.x / 2;
    tmp.set(0, s, 0).applyQuaternion(camera.quaternion).add(e.mesh.position);
    const [x, y, ok] = project(tmp.x, tmp.y, tmp.z);
    return ok ? [x, y] : null;
  }
  /** Position à l'écran du nom de chaque constellation. */
  function groupMarks() {
    return layout.groups.map((g) => project(g.x, g.y, g.z));
  }

  /* --- image --- */
  /** @param {{ time: number, dt: number, history: Float32Array, playing: string|null }} f */
  function render(f) {
    now = f.time;
    const { dt, history } = f;
    if (f.playing !== playingId) {
      playingId = f.playing;
      ripple();
    }

    // Caméra : vue libre (carte ou hélice), fondue vers la pochette mise au point.
    cam.x += (cam.tx - cam.x) * damp(7, dt);
    cam.y += (cam.ty - cam.y) * damp(7, dt);
    cam.dive += (cam.diveTo - cam.dive) * damp(6, dt);
    cam.travel += (cam.travelTo - cam.travel) * damp(5, dt);
    cam.tilt *= Math.exp(-dt * 2.6);
    cam.lift *= Math.exp(-dt * 2.6);
    const fe = items.get(cam.focus);
    if (fe) {
      focusPos.copy(fe.pos);
      focusDist = fe.sizeTo / (2 * TAN * view.focusFrac);
    }
    cam.mix += ((fe ? 1 : 0) - cam.mix) * damp(fe ? 4.2 : 5.5, dt);
    if (cam.mix < 0.0005) cam.mix = 0;
    const spiral = formation === 'spirale';
    const m = cam.mix * cam.mix * (3 - 2 * cam.mix);
    if (spiral) target.set(0, 0, SPIRAL.lead - cam.travel - SPIRAL.back);
    else target.set(cam.x, cam.y, 0);
    target.lerp(focusPos, m);
    const dist = (spiral ? SPIRAL.back : distAt(cam.dive)) * (1 - m) + focusDist * m;
    const yaw = clamp((still ? 0 : cam.px * 0.15) * (1 - m * 0.6) + cam.tilt, -0.6, 0.6);
    const pitch = clamp((still ? 0 : cam.py * 0.09) * (1 - m * 0.6) + cam.lift, -0.4, 0.4);
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target);
    const [sx, sy] = baseShift();
    camera.setViewOffset(view.w, view.h, -(sx + (view.focusShift[0] - sx) * m), -(sy + (view.focusShift[1] - sy) * m), view.w, view.h);
    camera.updateMatrixWorld();

    // Pochettes.
    const some = Boolean(fe);
    const lit = items.get(hoverId) || fe; // sous le curseur, sinon mise au point : on allume les titres du même artiste
    const kin = lit?.def.artist;
    let n = 0;
    const lp = linkGeo.attributes.position.array;
    for (const e of items.values()) {
      const u = e.dur ? clamp((now - e.t0) / e.dur, 0, 1) : 1;
      if (e.moving) {
        e.pos.lerpVectors(e.from, e.to, ease(u));
        e.pos.z += Math.sin(Math.PI * u) * e.arc;
        e.moving = u < 1;
      }
      const isPlay = e.id === playingId;
      const isFocus = e.id === cam.focus;
      const isHover = e.id === hoverId;
      const isKin = Boolean(kin) && e.active && e.def.artist === kin && e !== lit && !e.def.round;
      const beat = e.active && !still ? history[e.delay] : 0;
      e.hover += ((isHover && !isFocus ? 1 : 0) - e.hover) * damp(10, dt);
      e.glow += ((isPlay ? 1 : isHover || isFocus ? 0.7 : isKin ? 0.45 : 0) - e.glow) * damp(8, dt);
      e.size += (e.sizeTo - e.size) * damp(5, dt);
      const drift = still ? 0 : 0.07;
      e.mesh.position.set(e.pos.x + Math.sin(now * 0.5 + e.phase) * drift, e.pos.y + Math.cos(now * 0.42 + e.phase * 1.7) * drift, e.pos.z + (isFocus ? 0 : beat * 0.55) + e.hover * 0.3);
      e.mesh.quaternion.copy(camera.quaternion);
      if (u < 1 && u > 0) e.mesh.rotateY((1 - ease(u)) * TAU * e.spin); // un tour sur elle-même pendant le vol
      // Au point, la pochette bat à peine : elle doit rester dans son cadre, entre l'en-tête et le lecteur.
      e.mesh.scale.setScalar(e.size * (1 + beat * (isFocus ? 0.06 : isPlay ? 0.3 : 0.2) + e.hover * 0.14));
      const depth = camera.position.distanceTo(e.mesh.position);
      // Dans l'hélice, ce qui arrive sur la caméra s'efface avant de boucher la vue, et le fond se perd dans la nuit.
      const fog = spiral && !isFocus ? smooth(2.2, 4.6, depth) * (1 - smooth(22, 38, depth)) : smooth(0.5, 1.5, depth);
      const wantAlpha = e.gone ? 0 : e.active ? (some && !isFocus ? 0.2 : 1) : some ? 0.04 : 0.2;
      e.alpha += (wantAlpha - e.alpha) * damp(e.gone ? 9 : 5, dt);
      e.dim += ((e.active ? (some && !isFocus ? 0.6 : kin && !isKin && e !== lit ? 0.22 : 0) : 1) - e.dim) * damp(6, dt);
      if (e.ready && e.loaded < 1) e.loaded = Math.min(1, e.loaded + dt * 2.5);
      const opacity = e.alpha * fog;
      e.mat.uniforms.uOpacity.value = opacity;
      e.mat.uniforms.uGlow.value = e.glow;
      e.mat.uniforms.uDim.value = e.dim;
      e.mat.uniforms.uLoaded.value = e.loaded;
      e.mesh.visible = opacity > 0.012;
      e.mesh.renderOrder = isFocus ? 3 : isPlay || isHover ? 2 : e.active ? 1 : 0;
      if (isKin && n < LINKS) {
        lp.set([lit.mesh.position.x, lit.mesh.position.y, lit.mesh.position.z, e.mesh.position.x, e.mesh.position.y, e.mesh.position.z], n * 6);
        n += 1;
      }
      if (e.gone && e.alpha < 0.02) drop(e);
    }
    linkGeo.setDrawRange(0, n * 2);
    linkGeo.attributes.position.needsUpdate = true;
    linkMat.opacity += ((n ? 0.34 : 0) - linkMat.opacity) * damp(8, dt);

    // Les ondes du nuage respirent avec le son.
    const cloudy = formation === 'nuage' && order.length > 0 ? 1 : 0;
    contours.forEach((mesh) => {
      const { k, opacity, grow } = mesh.userData;
      const u = mesh.material.uniforms.uOpacity;
      u.value += (cloudy * opacity * (some ? 0.4 : 1) - u.value) * damp(3, dt);
      mesh.visible = u.value > 0.004;
      if (layout.ring) {
        const r = layout.ring * grow * (1 + history[Math.min(HIST - 1, 14 + k * 9)] * 0.05 + (still ? 0 : Math.sin(now * 0.6 - k * 0.7) * 0.006));
        mesh.scale.set(r * layout.stretch[0], r * layout.stretch[1], r);
      }
      mesh.position.z = -0.8 - k * 0.5;
    });

    // Le titre en cours émet des vagues en forme de nuage.
    const src = items.get(playingId);
    const sounding = src?.active && src.mesh.visible && !still ? 1 : 0;
    waveAlpha += (sounding - waveAlpha) * damp(4, dt);
    waves.forEach((mesh) => {
      const ph = (now * 0.32 + mesh.userData.k / waves.length) % 1;
      mesh.visible = waveAlpha > 0.01 && Boolean(src);
      if (!mesh.visible) return;
      mesh.position.copy(src.mesh.position);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar((src.mesh.scale.x / (HALF_W * 2)) * (2.6 + ph * 3.4));
      mesh.material.uniforms.uOpacity.value = (1 - ph) ** 1.6 * (0.16 + history[0] * 0.9) * waveAlpha;
    });

    dustMat.uniforms.uZ.value = camera.position.z;
    dustMat.uniforms.uTime.value = still ? 0 : now;
    regulate(f.dt);
    renderer.render(scene, camera);
  }

  function dispose() {
    items.forEach((e) => e.mat.dispose());
    textures.dispose();
    [plane, contourGeo, waveGeo, linkGeo, dustGeo].forEach((g) => g.dispose());
    [...contours, ...waves].forEach((mesh) => mesh.material.dispose());
    linkMat.dispose();
    dustMat.dispose();
    renderer.dispose();
  }

  return {
    resize,
    update,
    pan,
    zoom,
    pick,
    place,
    groupMarks,
    focus,
    release,
    render,
    dispose,
    home: () => goHome(false),
    hover: (id) => {
      hoverId = id;
    },
    pointer: (x, y) => {
      cam.px = x;
      cam.py = y;
    },
    setView: (patch) => Object.assign(view, patch),
  };
}
