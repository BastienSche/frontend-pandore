/**
 * Génère toute l'identité Kloud à partir de deux sources : la forme du nuage (src/lib/cloud.js)
 * et la police Unbounded, convertie en tracés pour que les logos ne dépendent d'aucune police.
 *
 *   npm run brand
 *
 * Sorties : public/brand/*.svg, public/favicon.svg, icônes PNG, image de partage,
 * et src/brand/paths.js (tracés réutilisés par les composants et le hero 3D).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { cloudPath, HALF_W, HALF_H } from '../src/lib/cloud.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (...p) => path.join(root, ...p);
const font = (w) => opentype.loadSync(out('node_modules/@fontsource/unbounded/files', `unbounded-latin-${w}-normal.woff`));

const C = { nuit: '#0c0907', os: '#f7efe2', cyan: '#ffb23e', violet: '#f0372b', corail: '#ff6a2b', cyanNuit: '#c26a00', violetNuit: '#c4241a' };

/** Texte → tracés. Renvoie le tracé complet, sa boîte, et chaque lettre séparément. */
function textPaths(f, text, size, spacingEm = 0) {
  const k = size / f.unitsPerEm;
  let x = 0;
  const letters = [];
  const glyphs = f.stringToGlyphs(text);
  glyphs.forEach((g, i) => {
    const p = g.getPath(x, 0, size);
    const b = p.getBoundingBox();
    if (p.commands.length) letters.push({ char: text[i], d: p.toPathData(2), box: [b.x1, b.y1, b.x2, b.y2].map((v) => +v.toFixed(2)) });
    const kern = glyphs[i + 1] ? f.getKerningValue(g, glyphs[i + 1]) : 0;
    x += (g.advanceWidth + kern) * k + spacingEm * size;
  });
  const box = [Math.min(...letters.map((l) => l.box[0])), Math.min(...letters.map((l) => l.box[1])), Math.max(...letters.map((l) => l.box[2])), Math.max(...letters.map((l) => l.box[3]))];
  return { d: letters.map((l) => l.d).join(''), box, letters };
}

const WORD = textPaths(font(800), 'Kloud', 100, -0.035);
const [wx1, wy1, wx2, wy2] = WORD.box;
const WW = wx2 - wx1;
const WH = wy2 - wy1;
/** Le mot, centré sur (cx, cy) et mis à la largeur voulue. */
const wordAt = (cx, cy, width, attrs) => {
  const s = width / WW;
  return `<path transform="translate(${(cx - (wx1 + WW / 2) * s).toFixed(2)} ${(cy - (wy1 + WH / 2) * s).toFixed(2)}) scale(${s.toFixed(4)})" d="${WORD.d}" ${attrs}/>`;
};

const U = 100; // 1 unité nuage = 100 unités SVG
const gradient = (id, a, mid, b, x1 = -HALF_W * U, x2 = HALF_W * U) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" x2="${x2}" y1="0" y2="0"><stop offset="0" stop-color="${a}"/><stop offset=".38" stop-color="${mid}"/><stop offset=".62" stop-color="${mid}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

/** Anneaux concentriques : du bord (net) vers le centre (arrondi, plus discret). */
function rings({ count, step, stroke, width = 3, fade = 0.72 }) {
  let s = '';
  for (let i = 0; i < count; i += 1) {
    const scale = 1 - step * i;
    const t = count > 1 ? i / (count - 1) : 0;
    s += `<path d="${cloudPath(scale, t * 0.9, U)}" fill="none" stroke="${stroke}" stroke-width="${(width * scale).toFixed(2)}" stroke-linejoin="round" opacity="${(1 - t * fade).toFixed(2)}"/>`;
  }
  return s;
}

const svg = (vb, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const PAD = 6;
const cloudBox = `${-HALF_W * U - PAD} ${-HALF_H * U - PAD} ${HALF_W * U * 2 + PAD * 2} ${HALF_H * U * 2 + PAD * 2}`;

const themes = {
  '': { g: gradient('k', C.cyan, C.os, C.violet), word: C.os },
  '-nuit': { g: gradient('k', C.cyanNuit, C.nuit, C.violetNuit), word: C.nuit },
};

const files = {};
for (const [suffix, t] of Object.entries(themes)) {
  // Logo principal : le nuage en courbes de niveau, le mot au centre.
  files[`kloud-logo${suffix}.svg`] = svg(cloudBox, rings({ count: 9, step: 0.056, stroke: 'url(#k)' }) + wordAt(0, 1, 104, `fill="${t.word}"`), t.g);
  // Symbole seul.
  files[`kloud-symbole${suffix}.svg`] = svg(cloudBox, rings({ count: 6, step: 0.15, stroke: 'url(#k)', width: 7.2, fade: 0.35 }), t.g);
  // Mot seul.
  files[`kloud-mot${suffix}.svg`] = svg(`${wx1 - 2} ${wy1 - 2} ${WW + 4} ${WH + 4}`, `<path d="${WORD.d}" fill="${t.word}"/>`);
  // Version horizontale : symbole + mot, pour la barre de navigation et les signatures.
  const symW = 150;
  const k = symW / (HALF_W * U * 2);
  const wordW = 250;
  const hH = HALF_H * U * 2 * k + 8;
  files[`kloud-horizontal${suffix}.svg`] = svg(
    `0 0 ${symW + 34 + wordW + 4} ${hH.toFixed(1)}`,
    `<g transform="translate(${symW / 2 + 2} ${(hH / 2).toFixed(1)}) scale(${k.toFixed(4)})">${rings({ count: 4, step: 0.21, stroke: 'url(#k)', width: 9.5, fade: 0.3 })}</g>` + wordAt(symW + 34 + wordW / 2, hH / 2, wordW, `fill="${t.word}"`),
    t.g,
  );
}

// Mot entouré de ses courbes de niveau (pied de page, grands formats).
const halo = [[58, 'url(#k)'], [48, C.nuit], [38, 'url(#k)'], [28, C.nuit], [18, C.os], [8, C.nuit]];
const hb = [wx1 - 34, wy1 - 34, WW + 68, WH + 68];
files['kloud-contours.svg'] = svg(
  hb.join(' '),
  `<rect x="${hb[0]}" y="${hb[1]}" width="${hb[2]}" height="${hb[3]}" fill="${C.nuit}"/>` +
    halo.map(([w, c]) => `<path d="${WORD.d}" fill="none" stroke="${c}" stroke-width="${w * 0.52}" stroke-linejoin="round"/>`).join('') +
    `<path d="${WORD.d}" fill="${C.os}"/>`,
  gradient('k', C.cyan, C.cyan, C.violet, wx1, wx2).replace('offset=".38"', 'offset=".2"').replace('offset=".62"', 'offset=".2"'),
);

// Icône : trois anneaux sur fond nuit. Lisible en 16 px, sert de favicon et d'icône d'app.
const icon = (radius) => {
  const k = 0.19;
  return svg(
    '0 0 64 64',
    `<rect width="64" height="64" rx="${radius}" fill="${C.nuit}"/><g transform="translate(32 32.5) scale(${k})">` +
      [[1, 0, C.os], [0.64, 0.5, C.cyan], [0.3, 1, C.corail]].map(([s, m, c]) => `<path d="${cloudPath(s, m, U)}" fill="none" stroke="${c}" stroke-width="15" stroke-linejoin="round"/>`).join('') +
      '</g>',
  );
};
const favicon = icon(14);

// Image de partage 1200 × 630.
const tag = textPaths(font(600), 'Achète-la. Garde-la.', 34, -0.03);
const cut = tag.letters.findIndex((l, i) => i > 9 && l.char === 'G');
const tagW = tag.box[2] - tag.box[0];
const og = svg(
  '0 0 1200 630',
  `<rect width="1200" height="630" fill="${C.nuit}"/><g transform="translate(600 268) scale(2.9)">${rings({ count: 9, step: 0.056, stroke: 'url(#k)' })}${wordAt(0, 1, 104, `fill="${C.os}"`)}</g>` +
    `<g transform="translate(${(600 - tagW / 2 - tag.box[0]).toFixed(1)} 560)"><path d="${tag.letters.slice(0, cut).map((l) => l.d).join('')}" fill="${C.os}"/><path d="${tag.letters.slice(cut).map((l) => l.d).join('')}" fill="${C.corail}"/></g>`,
  gradient('k', C.cyan, C.os, C.violet),
);

fs.mkdirSync(out('public/brand'), { recursive: true });
fs.mkdirSync(out('src/brand'), { recursive: true });
for (const [name, content] of Object.entries(files)) fs.writeFileSync(out('public/brand', name), content);
fs.writeFileSync(out('public/favicon.svg'), favicon);
fs.writeFileSync(out('public/brand/kloud-icone.svg'), icon(14));

const png = (source, size, file, extra = {}) => sharp(Buffer.from(source), { density: 400 }).resize(size, extra.h || size).png().toFile(out(file));
await Promise.all([
  png(icon(0), 180, 'public/apple-touch-icon.png'),
  png(icon(14), 192, 'public/icon-192.png'),
  png(icon(14), 512, 'public/icon-512.png'),
  png(og, 1200, 'public/brand/kloud-og.png', { h: 630 }),
  png(files['kloud-logo.svg'].replace(/(<svg[^>]*>)/, `$1<rect x="-1000" y="-1000" width="2000" height="2000" fill="${C.nuit}"/>`), 1600, 'public/brand/kloud-logo.png', { h: Math.round((1600 * (HALF_H * U * 2 + PAD * 2)) / (HALF_W * U * 2 + PAD * 2)) }),
]);

fs.writeFileSync(
  out('public/site.webmanifest'),
  JSON.stringify({ name: 'Kloud', short_name: 'Kloud', lang: 'fr', start_url: '/', display: 'standalone', background_color: C.nuit, theme_color: C.nuit, icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2) + '\n',
);

fs.writeFileSync(
  out('src/brand/paths.js'),
  `// Généré par scripts/build-brand.mjs — ne pas modifier à la main.\n// Le mot « Kloud » en tracés (Unbounded 800, corps 100, ligne de base à y = 0).\nexport const WORD = ${JSON.stringify({ d: WORD.d, box: WORD.box.map((v) => +v.toFixed(2)), letters: WORD.letters })};\n`,
);
console.log(`${Object.keys(files).length + 2} SVG, 5 PNG, manifest et src/brand/paths.js générés.`);
