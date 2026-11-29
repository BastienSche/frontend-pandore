/**
 * Le voyage : toute la page d'accueil est un seul tunnel d'ondes que l'on traverse au scroll.
 *
 *   arrivée   le nuage Kloud, le mot au centre (il s'assemble, puis se décompose quand on plonge)
 *   titres    les pochettes flottent de part et d'autre de l'axe
 *   projet    le manifeste, en grands mots que l'on traverse
 *   artistes  les avatars en orbite autour de l'axe
 *   sortie    l'appel aux artistes (affiché en HTML par-dessus)
 *   fond      au bout du tunnel, le ciel de Découvrir : tout le catalogue en nuage, vers lequel on plonge
 *
 * Les anneaux tiennent dans une géométrie et un shader. Tout réagit au son du lecteur.
 */
import * as THREE from 'three';
import { cloudPoints, SEG, FLAT, HALF_W, HALF_H } from '../lib/cloud.js';
import { WORD } from '../brand/paths.js';
import { THEME, unit } from '../lib/theme.js';
import { LOW, MOBILE, governor, loadSquare, makeRenderer } from './quality.js';

export const LEVELS = 32; // niveaux sonores, du plus proche de la caméra au plus lointain
const LENGTH = 124; // longueur totale du tunnel
const SPACING = 0.32; // distance entre deux anneaux
const MOUTH = 5; // profondeur sur laquelle le nuage se resserre et s'arrondit
const CAM_Z = 4.4;
const TAN = Math.tan((20 * Math.PI) / 180);
const MAX_TRACKS = 12;
const MAX_ARTISTS = 30;
const MAX_SKY = LOW ? 24 : 48; // pochettes du ciel aperçu au bout du tunnel

// Couleurs de la palette choisie (src/lib/theme.js). « CREAM » est la couleur du texte : sombre en thème clair.
const BG = unit(THEME.nuit);
const CREAM = unit(THEME.os);
const AMBER = unit(THEME.ambre);
const EMBER = unit(THEME.braise);
const ACCENT = unit(THEME.accent);
const CSS = { cream: THEME.os, accent: THEME.accent };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Passé l'entrée, l'axe du tunnel ondule. Décalage en unités du nuage (à multiplier par son échelle). */
export function bend(depth) {
  const k = smoothstep(MOUTH - 1, MOUTH + 5, depth);
  return [Math.sin(depth * 0.42) * 0.2 * k, Math.cos(depth * 0.33) * 0.1 * k];
}

/** Où se trouve chaque chose le long du tunnel, et combien de scroll on lui consacre. */
function plan(nTracks, nArtists) {
  const gallery = { from: 13, step: 2.6, n: nTracks };
  const galleryEnd = gallery.from + Math.max(1, nTracks) * gallery.step;
  const project = { from: galleryEnd + 3.5, step: 9 }; // textes espacés : on voit le suivant arriver de loin
  const projectEnd = project.from + 3 * project.step;
  // Les artistes vont par deux, de part et d'autre de l'axe : plus de monde sans allonger le tunnel.
  const pairs = Math.max(1, Math.ceil(nArtists / 2));
  const artists = { from: projectEnd + 12, step: 1.6, n: nArtists };
  const artistsEnd = artists.from + pairs * artists.step;
  const end = artistsEnd + 4;
  const dive = end + 5.5; // au-delà de l'appel aux artistes : on plonge jusqu'au fond, qui ouvre Découvrir
  // [profondeur de la caméra, écrans de scroll pour y arriver]
  const keys = [
    [-CAM_Z, 0],
    [gallery.from - 5.6, 1],
    [galleryEnd - 2.5, 0.32 * Math.max(3, nTracks)],
    [projectEnd + 0.5, 2.5],
    [artistsEnd - 1, 0.2 * Math.max(3, pairs) + 0.9],
    [end, 0.7],
    [dive, 1.1],
  ];
  const screens = keys.reduce((n, k) => n + k[1], 0);
  let acc = 0;
  const stops = keys.map(([depth, w]) => ({ depth, p: (acc += w) / screens }));
  const depthAt = (p) => {
    for (let i = 1; i < stops.length; i += 1) {
      if (p <= stops[i].p) return stops[i - 1].depth + ((p - stops[i - 1].p) / (stops[i].p - stops[i - 1].p)) * (stops[i].depth - stops[i - 1].depth);
    }
    return dive;
  };
  const progressAt = (depth) => {
    for (let i = 1; i < stops.length; i += 1) {
      if (depth <= stops[i].depth) return stops[i - 1].p + ((depth - stops[i - 1].depth) / (stops[i].depth - stops[i - 1].depth)) * (stops[i].p - stops[i - 1].p);
    }
    return 1;
  };
  return { gallery, galleryEnd, project, projectEnd, artists, artistsEnd, end, dive, screens, depthAt, progressAt };
}

/* ---------- anneaux ---------- */
function buildRings() {
  const pos = [];
  const ang = [];
  const dir = [];
  const idx = [];
  const count = Math.floor(LENGTH / SPACING);
  let base = 0;
  for (let i = 0; i < count; i += 1) {
    const depth = i * SPACING;
    const t = clamp(depth / MOUTH);
    const scale = 1 - 0.38 * t;
    const pts = cloudPoints(scale, t * 1.15);
    const half = (0.036 * scale) / 2;
    const [ox, oy] = bend(depth);
    for (let k = 0; k <= SEG; k += 1) {
      const p = pts[k % SEG];
      let dx = Math.cos(p[2]);
      let dy = Math.sin(p[2]) * FLAT;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      pos.push(p[0] + ox + dx * half, p[1] + oy + dy * half, -depth, p[0] + ox - dx * half, p[1] + oy - dy * half, -depth);
      ang.push(p[2], p[2]);
      dir.push(dx, dy, dx, dy);
      if (k < SEG) {
        const o = base + k * 2;
        idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    base += (SEG + 1) * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aAngle', new THREE.Float32BufferAttribute(ang, 1));
  geo.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2));
  geo.setIndex(idx);
  geo.userData.perRing = SEG * 6; // indices par anneau : les anneaux sont rangés du plus proche au plus lointain
  geo.userData.rings = count;
  return geo;
}

const vec = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;

const RING_VERTEX = `
  attribute float aAngle; attribute vec2 aDir;
  uniform float uTime; uniform float uIntro; uniform float uLev[${LEVELS}];
  varying float vT; varying float vX; varying float vLev; varying float vDepth; varying float vK;
  void main(){
    float t = clamp(-position.z / ${MOUTH.toFixed(1)}, 0., 1.);
    float ahead = max(0., cameraPosition.z - position.z);
    float lev = uLev[int(clamp(ahead / .42, 0., ${(LEVELS - 1).toFixed(1)}))];
    float id = -position.z * 3.1;
    float swell = sin(aAngle*3. + uTime*.55 + id*.33)*.014 + sin(aAngle*5. - uTime*.8 + id*.21)*.008;
    float sound = lev*(.05 + .035*sin(aAngle*9. + id*1.3 + uTime*2.));
    vec3 p = position; p.xy += aDir*(swell + sound);
    float k = clamp(uIntro*1.7 - t*.7, 0., 1.); k = 1. - pow(1. - k, 3.);
    p.z -= (1. - k)*2.4;
    vec4 mv = modelViewMatrix*vec4(p, 1.);
    vT = t; vX = position.x; vLev = lev; vDepth = -mv.z; vK = k;
    gl_Position = projectionMatrix*mv;
  }`;

const RING_FRAGMENT = `
  precision highp float;
  uniform float uDive;
  varying float vT; varying float vX; varying float vLev; varying float vDepth; varying float vK;
  void main(){
    vec3 c = mix(${vec(CREAM)}, mix(${vec(AMBER)}, ${vec(EMBER)}, smoothstep(-1.15, 1.15, vX)), .3 + .66*vT);
    float b = pow(1. - vT, 1.9)*.95 + .03;
    b = mix(b, pow(clamp(1. - (vDepth - .4)/9., 0., 1.), 1.6), uDive);
    b += vLev*.4*(1. - vT*(1. - uDive));
    b *= smoothstep(0., .5, vDepth)*vK;
    gl_FragColor = vec4(mix(${vec(BG)}, c, clamp(b, 0., 1.)), 1.);
  }`;

/** Ne dessine que les anneaux compris entre deux profondeurs (un seul appel de dessin, beaucoup moins de triangles). */
export function showRings(geo, from, to) {
  const { perRing, rings } = geo.userData;
  const a = Math.max(0, Math.min(rings - 1, Math.floor(from / SPACING)));
  const b = Math.max(a + 1, Math.min(rings, Math.ceil(to / SPACING) + 1));
  geo.setDrawRange(a * perRing, (b - a) * perRing);
}

/** Les anneaux prêts à poser dans une scène : accueil (voyage) ou fond des pages intérieures. */
export function createRings() {
  const levels = new Float32Array(LEVELS);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uIntro: { value: 0 }, uDive: { value: 0 }, uLev: { value: levels } },
    vertexShader: RING_VERTEX,
    fragmentShader: RING_FRAGMENT,
  });
  return { mesh: new THREE.Mesh(buildRings(), material), material, levels };
}

/** Échelle du nuage : il occupe la largeur sur grand écran, et déborde sur les côtés au format portrait. */
export function fitCloud(aspect) {
  const vh = TAN * CAM_Z * 2;
  const vw = vh * aspect;
  return Math.min(Math.max((0.98 * vw) / (HALF_W * 2), (0.62 * vh) / (HALF_H * 2)), (0.86 * vh) / (HALF_H * 2));
}

/* ---------- plans : mot, textes, pochettes ---------- */
const PLANE_VERTEX = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`;
// Texte ou lettre : la texture donne la forme (alpha), la couleur vient d'un dégradé ou de la texture.
const INK_FRAGMENT = `
  precision highp float;
  uniform sampler2D uMap; uniform vec3 uA; uniform vec3 uB; uniform float uOpacity; uniform float uOwn;
  varying vec2 vUv;
  void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(mix(mix(uA, uB, vUv.x), t.rgb, uOwn), t.a*uOpacity); }`;
// Pochette ou avatar : image recadrée au carré, coins arrondis (uRound = .5 donne un disque), liseré quand elle joue.
const IMAGE_FRAGMENT = `
  precision highp float;
  uniform sampler2D uMap; uniform vec2 uCrop; uniform float uOpacity; uniform float uGlow; uniform float uRound; uniform float uLoaded;
  varying vec2 vUv;
  void main(){
    vec2 q = abs(vUv - .5) - (.5 - uRound);
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound;
    vec3 c = mix(${vec(unit(THEME.encre2))}, texture2D(uMap, (vUv - .5)*uCrop + .5).rgb, uLoaded);
    c = mix(c, ${vec(ACCENT)}, smoothstep(-.045, -.03, d)*uGlow);
    gl_FragColor = vec4(c, (1. - smoothstep(-.008, .004, d))*uOpacity);
  }`;

function inkMaterial(canvas, a = CREAM, b = CREAM, own = 0) {
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 4;
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uA: { value: new THREE.Vector3(...a) }, uB: { value: new THREE.Vector3(...b) }, uOpacity: { value: 1 }, uOwn: { value: own } },
    vertexShader: PLANE_VERTEX,
    fragmentShader: INK_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
}

const BLANK = new THREE.DataTexture(new Uint8Array([36, 27, 19, 255]), 1, 1);
BLANK.needsUpdate = true;

/**
 * Pochette ou avatar. L'empreinte (`fallback`, une image générée sur place) s'affiche tout de suite ;
 * la vraie image la remplace dès qu'elle est arrivée. Si elle n'arrive jamais, l'empreinte reste.
 */
function imageMaterial(url, round, fallback, lazy = false) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: BLANK }, uCrop: { value: new THREE.Vector2(1, 1) }, uOpacity: { value: 0 }, uGlow: { value: 0 }, uRound: { value: round }, uLoaded: { value: 0 } },
    vertexShader: PLANE_VERTEX,
    fragmentShader: IMAGE_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  // Images réduites et recadrées au carré avant d'aller à la carte graphique (voir quality.js).
  let real = false;
  const jobs = [];
  const show = (tex, isReal) => {
    if (!tex) return;
    if (real || mat.userData.dead) return tex.dispose(); // déjà remplacée, ou scène fermée entre-temps
    const old = mat.uniforms.uMap.value;
    mat.uniforms.uMap.value = tex;
    mat.uniforms.uLoaded.value = 1;
    if (old !== BLANK) old.dispose();
    real = isReal;
  };
  const fetch = (src, real) => {
    const job = loadSquare(src, round ? 256 : undefined);
    jobs.push(job);
    job.promise.then((tex) => show(tex, real));
  };
  if (fallback && fallback !== url) fetch(fallback, false);
  // `lazy` : la vraie image attend qu'on approche (fin du tunnel), pour ne pas tout télécharger à l'arrivée.
  const start = () => url && !mat.userData.started && ((mat.userData.started = true), fetch(url, true));
  if (lazy) mat.userData.start = start;
  else start();
  mat.userData.cancel = () => jobs.forEach((j) => j.cancel());
  return mat;
}

/* ---------- le mot « Kloud » ---------- */
const PX = 3.3; // pixels de texture par unité de tracé
const PAD = 150; // marge autour du mot, pour les halos
const BAND = 13; // épaisseur d'un halo, en pixels de texture
const HALOS = 5;
// Chaque lettre a sa trajectoire de dispersion : direction, rotation, avance vers la caméra.
const SCATTER = [
  { x: -1.15, y: 0.55, rot: -0.55, z: 1.6 },
  { x: -0.5, y: -0.75, rot: 0.38, z: 0.3 },
  { x: 0.08, y: 0.85, rot: -0.28, z: 2.4 },
  { x: 0.62, y: -0.6, rot: 0.42, z: 0.9 },
  { x: 1.2, y: 0.4, rot: -0.48, z: 2.0 },
];

function buildWord() {
  const [x1, y1, x2, y2] = WORD.box;
  const w = x2 - x1;
  const h = y2 - y1;
  const cx = x1 + w / 2;
  const cy = y1 + h / 2;
  const group = new THREE.Group();
  const whole = new Path2D(WORD.d);
  const halos = [];
  const letters = [];
  const cw = Math.ceil(w * PX + PAD * 2);
  const ch = Math.ceil(h * PX + PAD * 2);
  // Halos : la bande comprise entre deux distances au tracé du mot.
  for (let k = HALOS; k >= 1; k -= 1) {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const g = canvas.getContext('2d');
    g.setTransform(PX, 0, 0, PX, PAD - x1 * PX, PAD - y1 * PX);
    g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = (2 * 2 * k * BAND) / PX;
    g.stroke(whole);
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = (2 * (2 * k - 1) * BAND) / PX;
    g.stroke(whole);
    g.fill(whole);
    const tint = 0.3 + 0.14 * k;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cw / PX, ch / PX), inkMaterial(canvas, mix(CREAM, AMBER, tint), mix(CREAM, EMBER, tint)));
    mesh.renderOrder = 10 - k;
    group.add(mesh);
    halos.push({ mesh, k, opacity: [0.95, 0.8, 0.62, 0.46, 0.32][k - 1] });
  }
  // Lettres : un plan chacune, pour pouvoir les séparer.
  WORD.letters.forEach((letter, i) => {
    const [a, b, c, d] = letter.box;
    const m = 6;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((c - a) * PX + m * 2);
    canvas.height = Math.ceil((d - b) * PX + m * 2);
    const g = canvas.getContext('2d');
    g.setTransform(PX, 0, 0, PX, m - a * PX, m - b * PX);
    g.fillStyle = '#fff';
    g.fill(new Path2D(letter.d));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(canvas.width / PX, canvas.height / PX), inkMaterial(canvas));
    mesh.renderOrder = 20 + i;
    group.add(mesh);
    letters.push({ mesh, home: [(a + c) / 2 - cx, -((b + d) / 2 - cy)], ...SCATTER[i % SCATTER.length] });
  });
  return { group, halos, letters, width: w };
}

/* ---------- textes du tunnel ---------- */
const TEXTS = [
  { lines: ['Écoute.'], sub: 'Un extrait suffit pour savoir.', at: (l) => l.gallery.from - 2.7 },
  { lines: ['Possédé,', 'pas loué.'], at: (l) => l.project.from },
  { lines: ['Un paiement,', 'une fois.'], sub: 'Le titre reste dans ta bibliothèque. Pas d’abonnement, pas de date de fin.', at: (l) => l.project.from + l.project.step },
  { lines: ['Le fichier', 'original.'], sub: 'Lecture intégrale et téléchargement du fichier déposé par l’artiste, WAV compris.', at: (l) => l.project.from + l.project.step * 2 },
  { lines: ['95 %', 'pour l’artiste.'], sub: 'C’est l’artiste qui fixe le prix. Kloud prélève 5 % sur chaque vente.', at: (l) => l.project.from + l.project.step * 3 },
  { lines: ['Ceux qui', 'publient ici.'], at: (l) => l.artists.from - 2.9 },
];

function wrap(g, text, max) {
  const out = [];
  let line = '';
  text.split(' ').forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  });
  return line ? [...out, line] : out;
}

function drawText({ lines, sub }) {
  const W = 1600;
  const pad = 50;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const display = (size) => `600 ${size}px Unbounded, "Arial Rounded MT Bold", sans-serif`;
  let size = 176;
  g.font = display(size);
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > W - pad * 2) size *= (W - pad * 2) / widest;
  const subSize = 50;
  g.font = `500 ${subSize}px "Instrument Sans", Arial, sans-serif`;
  const subLines = sub ? wrap(g, sub, W * 0.72) : [];
  canvas.width = W;
  canvas.height = Math.ceil(pad * 2 + lines.length * size * 1.04 + (subLines.length ? 46 + subLines.length * subSize * 1.35 : 0));
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = display(size);
  lines.forEach((l, i) => {
    g.fillStyle = lines.length > 1 && i === lines.length - 1 ? CSS.accent : CSS.cream;
    g.fillText(l, W / 2, pad + size * 0.86 + i * size * 1.04);
  });
  g.font = `500 ${subSize}px "Instrument Sans", Arial, sans-serif`;
  g.fillStyle = THEME.os;
  g.globalAlpha = 0.8;
  subLines.forEach((l, i) => g.fillText(l, W / 2, pad + lines.length * size * 1.04 + 46 + subSize + i * subSize * 1.35));
  return canvas;
}

function drawLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  g.font = '600 46px "Instrument Sans", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = CSS.cream;
  let label = text;
  while (g.measureText(label).width > 600 && label.length > 4) label = `${label.slice(0, -2).trimEnd()}…`;
  g.fillText(label, 320, 50);
  return canvas;
}

function free(object) {
  object.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    const map = o.material.uniforms?.uMap?.value;
    if (map && map !== BLANK) map.dispose();
    o.material.userData.dead = true;
    o.material.userData.cancel?.();
    o.material.dispose();
  });
}

/**
 * @param {HTMLCanvasElement} canvas
 */
export function createJourney(canvas) {
  const renderer = makeRenderer(canvas);
  renderer.setClearColor(THEME.nuit, 1);
  const regulate = governor(renderer);
  let lastTime = 0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  const cloud = new THREE.Group();
  scene.add(cloud);

  const rings = createRings();
  const { levels, material: ringMaterial } = rings;
  cloud.add(rings.mesh);

  const word = buildWord();
  scene.add(word.group);

  const stage = new THREE.Group(); // pochettes, textes, avatars
  scene.add(stage);
  const square = new THREE.PlaneGeometry(1, 1);
  const raycaster = new THREE.Raycaster();
  let covers = [];
  let avatars = [];
  let sky = []; // le ciel de Découvrir, au bout du tunnel
  let texts = [];
  let layout = plan(0, 0);

  // Dimensions qui dépendent de l'écran.
  let scale = 1; // échelle du nuage
  let wordScale = 1;
  let side = 0.95; // écart des pochettes par rapport à l'axe
  let coverSize = 1;
  let portrait = false;
  let textWidth = 2.4;
  let camDepth = -CAM_Z;
  let size = [1, 1]; // taille du canevas en pixels CSS
  const sky0 = new THREE.Vector3(); // centre du ciel du bout, là où regarde la caméra à la fin

  const axis = (depth) => bend(depth).map((v) => v * scale);

  function resize(width, height) {
    size = [width, height];
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const vh = TAN * CAM_Z * 2;
    const vw = vh * camera.aspect;
    scale = fitCloud(camera.aspect);
    cloud.scale.set(scale, scale, 1);
    const worldW = Math.min(0.34 * HALF_W * 2 * scale, 0.74 * vw);
    wordScale = worldW / word.width;
    word.group.scale.setScalar(wordScale); // uniforme : les lettres tournent sans se déformer
    // Les pochettes suivent la largeur de l'écran : plus la fenêtre est étroite, plus elles sont petites
    // et proches de l'axe, pour rester entières à l'écran.
    const near = TAN * 3.5 * camera.aspect;
    side = clamp(near * 0.42, 0.45, 0.9);
    coverSize = clamp(near * 0.36, 0.4, 0.8);
    // Écran en hauteur (téléphone) : les pochettes passent au-dessus et au-dessous de l'axe, où il y a la place.
    portrait = camera.aspect < 0.8;
    if (portrait) coverSize = Math.min(0.78, near * 1.25);
    textWidth = Math.min(2.4, 0.9 * TAN * 2 * 3.6 * camera.aspect);
    texts.forEach((t) => t.mesh.scale.set(textWidth, textWidth * t.ratio, 1));
    return (worldW / vw) * width; // largeur du mot à l'écran, en pixels CSS
  }

  /** Les textes ont besoin des polices : à appeler une fois qu'elles sont chargées. */
  function buildTexts() {
    texts.forEach((t) => (stage.remove(t.mesh), free(t.mesh)));
    texts = TEXTS.map((def) => {
      const c = drawText(def);
      const mesh = new THREE.Mesh(square, inkMaterial(c, CREAM, CREAM, 1));
      mesh.renderOrder = 40;
      const ratio = c.height / c.width;
      mesh.scale.set(textWidth, textWidth * ratio, 1);
      stage.add(mesh);
      return { mesh, ratio, at: def.at };
    });
  }

  /**
   * @param {{ tracks: Array<{id: string, image: string, fallback?: string}>, artists: Array<{id: string, image: string, fallback?: string, name: string}> }} content
   */
  function setContent({ tracks = [], artists = [], catalogue = [] }) {
    [...covers, ...avatars, ...sky].forEach((o) => (stage.remove(o.mesh), free(o.mesh)));
    // Le ciel du bout : les pochettes en graines de tournesol dans la silhouette du nuage, comme sur Découvrir.
    const edge = cloudPoints(1, 0.3);
    const n = Math.min(MAX_SKY, catalogue.length);
    sky = catalogue.slice(0, n).map((t, i) => {
      const k = Math.round((((i * 2.399963) % (Math.PI * 2)) / (Math.PI * 2)) * SEG) % SEG;
      const rho = Math.sqrt((i + 0.5) / n) * 0.9;
      const mesh = new THREE.Mesh(square, imageMaterial(t.image, 0.085, t.fallback, true));
      mesh.renderOrder = 30;
      stage.add(mesh);
      return { mesh, i, x: edge[k][0] * rho, y: edge[k][1] * rho, z: ((i * 7919) % 13) / 13 - 0.5 };
    });
    covers = tracks.slice(0, MAX_TRACKS).map((t, i) => {
      const mesh = new THREE.Mesh(square, imageMaterial(t.image, 0.085, t.fallback));
      mesh.userData = { type: 'track', index: i, id: t.id };
      stage.add(mesh);
      return { mesh, id: t.id, i };
    });
    avatars = artists.slice(0, MAX_ARTISTS).map((a, i) => {
      const mesh = new THREE.Mesh(square, imageMaterial(a.image, 0.5, a.fallback));
      mesh.userData = { type: 'artist', index: i, id: a.id };
      const label = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.33), inkMaterial(drawLabel(a.name), CREAM, CREAM, 1));
      label.position.y = -0.74;
      label.renderOrder = 41;
      mesh.add(label);
      stage.add(mesh);
      return { mesh, label, id: a.id, i };
    });
    layout = plan(covers.length, avatars.length);
    return layout.screens;
  }

  /** Repères de scroll (0 → 1) des sections. */
  function marks() {
    return {
      arrivee: 0,
      titres: layout.progressAt(layout.gallery.from - 2.7 - 3.4),
      projet: layout.progressAt(layout.project.from - 3.4),
      artistes: layout.progressAt(layout.artists.from - 2.9 - 3.4),
      sortie: layout.progressAt(layout.end),
      decouvrir: 1,
    };
  }

  /** Ce qui se trouve sous le pointeur : une pochette ou un avatar. */
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    const targets = [...covers, ...avatars].filter((o) => o.mesh.visible && o.mesh.material.uniforms.uOpacity.value > 0.4).map((o) => o.mesh);
    const hit = raycaster.intersectObjects(targets, false)[0];
    return hit ? hit.object.userData : null;
  }

  const probe = new THREE.Vector3();
  /**
   * Où se trouve à l'écran la pochette n° i : centre et demi-côté en pixels CSS, ou null si elle n'est pas
   * (ou presque pas) visible. Sert à accrocher la fiche du titre survolé.
   */
  function anchor(i) {
    const c = covers[i];
    if (!c || !c.mesh.visible || c.mesh.material.uniforms.uOpacity.value < 0.35) return null;
    c.mesh.updateMatrixWorld();
    probe.setFromMatrixPosition(c.mesh.matrixWorld).project(camera);
    if (probe.z > 1) return null;
    const x = (probe.x * 0.5 + 0.5) * size[0];
    const y = (-probe.y * 0.5 + 0.5) * size[1];
    probe.set(0.5, 0, 0).applyMatrix4(c.mesh.matrixWorld).project(camera);
    const half = Math.abs((probe.x * 0.5 + 0.5) * size[0] - x);
    return { x, y, half };
  }

  /**
   * @param {{ time: number, intro: number, progress: number, pointer: [number, number], levels: Float32Array, bass: number, playingId?: string, hover?: {type: string, id: string}|null, snap?: boolean }} f
   */
  function render(f) {
    levels.set(f.levels);
    const wanted = layout.depthAt(f.progress);
    camDepth += (wanted - camDepth) * (f.snap ? 1 : 0.12);
    const dc = camDepth;
    const dive = clamp((dc + CAM_Z) / (CAM_Z + 3)); // 0 à l'arrivée, 1 une fois dans le tunnel

    const u = ringMaterial.uniforms;
    u.uTime.value = f.time;
    u.uIntro.value = f.intro;
    u.uDive.value = smoothstep(0, 0.3, dive);

    const [px, py] = f.pointer;
    const here = axis(dc);
    const ahead = axis(dc + 5);
    // Au bout, le regard quitte l'axe du tunnel pour se poser droit sur le ciel de Découvrir.
    const L = layout;
    const atSky = axis(L.dive - 0.3);
    sky0.set(atSky[0], atSky[1], -(L.dive + 4.2));
    const face = smoothstep(L.end - 3, L.end + 1.5, dc);
    camera.position.set(here[0] + px * 0.16 * (1 - face), here[1] - py * 0.1 * (1 - face), -dc);
    camera.lookAt(
      ahead[0] + px * 0.05 + (sky0.x - ahead[0]) * face,
      ahead[1] - py * 0.03 + (sky0.y - ahead[1]) * face,
      -dc - 5 + (sky0.z + dc + 5) * face,
    );
    // Le nuage ne penche sous le curseur qu'à l'arrivée : plus loin, cela tordrait tout le tunnel.
    const lean = 1 - smoothstep(0, 0.25, dive);
    cloud.rotation.set(py * 0.1 * lean, px * 0.2 * lean, Math.sin(f.time * 0.2) * 0.015 * lean);
    word.group.rotation.set(py * 0.16, px * 0.3, 0);

    // --- le mot : 0 = assemblé, 1 = décomposé. L'arrivée rejoue la décomposition à l'envers.
    const arrive = 1 - Math.pow(1 - Math.min(1, f.intro * 1.25), 3);
    const apart = Math.max(1 - arrive, smoothstep(0.03, 0.8, dive));
    const spread = word.width * 0.42;
    word.group.visible = dive < 1;
    for (const l of word.letters) {
      const z = l.z * apart; // en unités monde
      l.mesh.position.set(l.home[0] + l.x * spread * apart, l.home[1] + l.y * spread * apart, z / wordScale);
      l.mesh.rotation.set(l.rot * 0.5 * apart, l.rot * 1.3 * apart, l.rot * apart);
      l.mesh.scale.setScalar(1 + f.bass * 0.06);
      // Une lettre s'efface avant de traverser la caméra, pour ne jamais remplir l'écran.
      l.mesh.material.uniforms.uOpacity.value = (1 - smoothstep(0.72, 1, apart)) * smoothstep(0.5, 2.2, camera.position.z - z);
    }
    for (const h of word.halos) {
      const pulse = (f.levels[Math.min(LEVELS - 1, 8 + h.k * 2)] || 0) * 0.09 + Math.sin(f.time * 0.9 - h.k * 0.7) * 0.01;
      const z = -0.05 * h.k - apart * h.k * 0.5;
      h.mesh.scale.setScalar(1 + apart * h.k * 0.55 + pulse * h.k * 0.5);
      h.mesh.position.z = z / wordScale;
      h.mesh.material.uniforms.uOpacity.value = h.opacity * Math.pow(1 - apart, 1.5) * smoothstep(0.5, 2.2, camera.position.z - z);
    }

    // --- textes : ils arrivent de loin, grossissent, puis on les traverse.
    const full = textWidth / (TAN * 2 * camera.aspect); // distance à laquelle un texte remplit la largeur
    let blocked = 0; // tant qu'un texte est devant nous, il masque ceux qui le suivent : jamais deux superposés
    for (let i = 0; i < texts.length; i += 1) {
      const t = texts[i];
      const depth = t.at(layout);
      const d = depth - dc;
      const near = smoothstep(full * 0.72, full * 1.05, d); // s'efface quand on le traverse
      let o = d > 0 ? near * smoothstep(26, 17, d) * (1 - blocked) : 0;
      if (i === 0) o *= smoothstep(0.5, 1, dive); // le premier attend que le mot « Kloud » se soit dispersé
      if (d > 0) blocked = Math.max(blocked, near);
      t.mesh.visible = o > 0.01;
      if (!t.mesh.visible) continue;
      const a = axis(depth);
      t.mesh.position.set(a[0], a[1], -depth);
      t.mesh.material.uniforms.uOpacity.value = o;
    }

    // --- pochettes : de part et d'autre de l'axe.
    let focus = -1;
    let nearest = Infinity;
    for (const c of covers) {
      const depth = layout.gallery.from + c.i * layout.gallery.step;
      const d = depth - dc;
      const o = smoothstep(15, 9, d) * smoothstep(0.8, 2, d);
      c.mesh.visible = o > 0.01;
      if (!c.mesh.visible) continue;
      if (d > 1.5 && d < 7 && d < nearest) {
        nearest = d;
        focus = c.i;
      }
      const s = c.i % 2 ? 1 : -1;
      const a = axis(depth);
      const playing = f.playingId === c.id;
      const hover = f.hover?.type === 'track' && f.hover.id === c.id;
      if (portrait) {
        c.mesh.position.set(a[0] + s * 0.08 + Math.sin(f.time * 0.8 + c.i) * 0.02, a[1] + s * 0.5, -depth);
        c.mesh.rotation.set(s * 0.25, 0, Math.sin(f.time * 0.5 + c.i * 1.7) * 0.02);
      } else {
        c.mesh.position.set(a[0] + s * side, a[1] + ((c.i % 3) - 1) * 0.1 + Math.sin(f.time * 0.8 + c.i) * 0.03, -depth);
        c.mesh.rotation.set(0, -s * 0.3, Math.sin(f.time * 0.5 + c.i * 1.7) * 0.02);
      }
      c.mesh.scale.setScalar(coverSize * (1 + (playing ? f.bass * 0.1 : 0) + (hover ? 0.06 : 0)));
      c.mesh.material.uniforms.uOpacity.value = o;
      c.mesh.material.uniforms.uGlow.value = playing ? 1 : hover ? 0.7 : 0;
    }

    // --- artistes : en orbite autour de l'axe.
    for (const v of avatars) {
      const pair = Math.floor(v.i / 2);
      const depth = layout.artists.from + pair * layout.artists.step + (v.i % 2) * 0.35;
      const d = depth - dc;
      const o = smoothstep(13, 8, d) * smoothstep(0.9, 2, d);
      v.mesh.visible = o > 0.01;
      if (!v.mesh.visible) continue;
      const a = axis(depth);
      const angle = pair * 2.4 + (v.i % 2) * Math.PI + f.time * 0.14; // les deux d'une paire se font face
      const hover = f.hover?.type === 'artist' && f.hover.id === v.id;
      v.mesh.position.set(a[0] + Math.cos(angle) * side * 0.95, a[1] + Math.sin(angle) * 0.3, -depth);
      v.mesh.scale.setScalar(coverSize * 0.46 * (hover ? 1.1 : 1));
      v.mesh.material.uniforms.uOpacity.value = o;
      v.mesh.material.uniforms.uGlow.value = hover ? 0.8 : 0;
      v.label.material.uniforms.uOpacity.value = o;
    }

    // --- le ciel de Découvrir, au bout : le tunnel s'ouvre sur lui. Il est cadré pour tenir dans l'écran
    // une fois arrivé tout près, sous le titre, comme la première vue de Découvrir.
    {
      const l = layout;
      const depth = l.dive + 4.2;
      const grow = smoothstep(l.end - 4, l.dive - 0.2, dc);
      if (dc > l.artists.from - 6) sky.forEach((s) => s.mesh.material.userData.start?.()); // on approche du fond : les pochettes se chargent
      const reach = TAN * (depth - (l.dive - 0.3)); // demi-hauteur visible à l'arrivée
      const wide = Math.min((reach * 0.52) / HALF_H, (reach * camera.aspect * 0.8) / HALF_W);
      const cell = Math.sqrt((Math.PI * HALF_W * HALF_H * wide * wide * 0.82) / Math.max(1, sky.length));
      const size = Math.min(0.55, cell * 0.62);
      const low = reach * 0.1; // un peu sous le centre : le titre est au-dessus
      for (const s of sky) {
        const o = smoothstep(l.end - 2, l.end + 1.5, dc) * smoothstep(0.6, 1.6, depth - dc);
        s.mesh.visible = o > 0.01;
        if (!s.mesh.visible) continue;
        // Les pochettes arrivent de plus loin et se rassemblent en nuage à mesure qu'on approche.
        const gather = 0.8 + grow * 0.2;
        s.mesh.position.set(sky0.x + s.x * wide * gather, sky0.y - low + s.y * wide * gather + Math.sin(f.time * 0.6 + s.i) * 0.02, -depth - s.z * 0.6 * (1 - grow) - (1 - grow) * 3);
        s.mesh.quaternion.copy(camera.quaternion); // de face, comme dans Découvrir
        s.mesh.rotateZ(Math.sin(f.time * 0.4 + s.i * 1.3) * 0.03);
        s.mesh.scale.setScalar(size * (1 + (f.levels[s.i % LEVELS] || 0) * 0.08));
        s.mesh.material.uniforms.uOpacity.value = o;
      }
    }

    // Seuls les anneaux devant la caméra sont dessinés : au-delà d'une dizaine d'unités, ils sont fondus au noir.
    // À l'arrivée on voit loin dans le tunnel (anneaux pâles) ; une fois dedans, une quinzaine d'unités suffit.
    // Le tunnel s'arrête juste après l'appel aux artistes : au-delà, l'espace est ouvert sur le ciel.
    showRings(rings.mesh.geometry, Math.max(0, dc - 1), Math.min(L.end + 1.5, Math.max(dc + 13, 34 - Math.max(0, dc + CAM_Z) * 3)));
    regulate(f.time - lastTime);
    lastTime = f.time;
    renderer.render(scene, camera);

    const l = layout;
    const section = dc < l.gallery.from - 6.2 ? 'arrivee' : dc < l.galleryEnd - 1 ? 'titres' : dc < l.projectEnd + 1 ? 'projet' : dc < l.end - 3 ? 'artistes' : 'sortie';
    // exit : l'appel aux artistes ; fond : la plongée finale, de 0 à 1, qui ouvre Découvrir.
    const fond = smoothstep(l.end + 0.6, l.dive - 0.3, dc);
    // porte : le titre « Découvrir » au-dessus du ciel, visible entre la sortie du tunnel et la plongée.
    const porte = smoothstep(l.end + 0.8, l.end + 2.4, dc) * (1 - smoothstep(l.dive - 1.6, l.dive - 0.5, dc));
    return { dive, focus, section, exit: smoothstep(l.end - 2.8, l.end - 0.5, dc) * (1 - smoothstep(l.end + 0.2, l.end + 1.6, dc)), fond, porte };
  }

  function dispose() {
    free(scene);
    square.dispose();
    renderer.dispose();
  }

  return { resize, buildTexts, setContent, marks, pick, anchor, render, dispose };
}
