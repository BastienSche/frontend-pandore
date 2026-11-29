/**
 * Le partage d'un artiste : trois façons de faire connaître sa page.
 *   - Carte : une image prête à poster (story 9:16, post 4:5, carré), dessinée sur place aux couleurs de Kloud,
 *     avec la photo, le nom, les genres, les chiffres et un QR code vers la page ;
 *   - QR code : à imprimer ou à afficher (flyers, merch, concerts), en PNG ou en SVG ;
 *   - Lien : à copier, ou à envoyer directement sur les réseaux.
 * Le QR code est généré dans le navigateur (src/lib/qr.js) : il marche aussi en démonstration.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { HOSTED, REAL } from '../lib/api.js';
import { cloudPath, HALF_W } from '../lib/cloud.js';
import { artistAvatar, portrait } from '../lib/fingerprint.js';
import { count, genreTags } from '../lib/format.js';
import { PUBLIC_SITE } from '../lib/page.js';
import { qrMatrix, qrPath } from '../lib/qr.js';
import { THEME } from '../lib/theme.js';
import { WORD } from '../brand/paths.js';
import { useToast } from '../state/toast.jsx';
import { Tabs } from './Charts.jsx';
import { DownIcon, ShareIcon } from './Icons.jsx';
import Modal from './Modal.jsx';

/** L'adresse à partager : le site officiel avec les vraies données, ce site-ci en démonstration. */
export const shareUrl = (path) => (REAL && !HOSTED ? PUBLIC_SITE : window.location.origin) + path; // en ligne : ce site même
const short = (url) => url.replace(/^https?:\/\//, '');
const slug = (s) => String(s || 'kloud').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kloud';

/** QR code en SVG, net à toutes les tailles. */
export function QrCode({ text, size = 200, className = '' }) {
  const matrix = useMemo(() => qrMatrix(text), [text]);
  const n = matrix.length + 8;
  return (
    <svg className={className} viewBox={`0 0 ${n} ${n}`} width={size} height={size} role="img" aria-label={`QR code vers ${short(text)}`} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={qrPath(matrix, 4)} fill="#141110" />
    </svg>
  );
}

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const toBlob = (canvas) => new Promise((resolve, reject) => {
  try {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image impossible à créer'))), 'image/png');
  } catch (err) {
    reject(err);
  }
});
const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

/* ---------- la carte ---------- */
const FORMATS = {
  story: { label: 'Story', ratio: '9:16', w: 1080, h: 1920, logo: 150, cy: 660, r: 240, name: 1060, qr: 300, row: false },
  post: { label: 'Post', ratio: '4:5', w: 1080, h: 1350, logo: 120, cy: 480, r: 190, name: 805, qr: 230, row: true },
  carre: { label: 'Carré', ratio: '1:1', w: 1080, h: 1080, logo: 100, cy: 380, r: 150, name: 640, qr: 190, row: true },
};

function fit(ctx, text, font, size, max) {
  let s = size;
  ctx.font = font(s);
  while (ctx.measureText(text).width > max && s > 24) {
    s -= 4;
    ctx.font = font(s);
  }
  return s;
}

function drawQr(ctx, matrix, x, y, size) {
  const n = matrix.length + 6; // marge blanche de trois modules
  const cell = size / n;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, size * 0.08);
  ctx.fill();
  ctx.fillStyle = '#141110';
  matrix.forEach((row, j) => row.forEach((dark, i) => {
    if (dark) ctx.fillRect(Math.floor(x + (i + 3) * cell), Math.floor(y + (j + 3) * cell), Math.ceil(cell), Math.ceil(cell));
  }));
}

/** Dessine la carte d'un artiste. `avatar` : image déjà chargée (ou null pour l'empreinte). */
function drawCard(canvas, f, { artist, url, avatar, matrix }) {
  const { w, h } = f;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const cx = w / 2;

  // Fond : la nuit de la palette, une lueur chaude derrière la photo, et les courbes du nuage Kloud.
  ctx.fillStyle = THEME.nuit;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, f.cy, f.r * 0.4, cx, f.cy, w * 0.9);
  glow.addColorStop(0, `${THEME.accent}55`);
  glow.addColorStop(0.45, `${THEME.ambre}22`);
  glow.addColorStop(1, `${THEME.nuit}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(cx, f.cy);
  const unit = (f.r * 1.15) / HALF_W;
  for (let k = 0; k < 9; k += 1) {
    const ring = new Path2D(cloudPath(1 + k * 0.32, 0.3, unit));
    ctx.strokeStyle = k % 2 ? THEME.braise : THEME.ambre;
    ctx.globalAlpha = Math.max(0.05, 0.55 - k * 0.06);
    ctx.lineWidth = 5;
    ctx.stroke(ring);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Le mot Kloud en haut.
  const [x1, y1, x2, y2] = WORD.box;
  const ws = 230 / (x2 - x1);
  ctx.save();
  ctx.translate(cx - ((x2 - x1) * ws) / 2 - x1 * ws, f.logo - y1 * ws - (y2 - y1) * ws);
  ctx.scale(ws, ws);
  ctx.fillStyle = THEME.os;
  ctx.fill(new Path2D(WORD.d));
  ctx.restore();

  // La photo, en rond, cerclée d'accent.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, f.cy, f.r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = THEME.encre2;
  ctx.fill();
  ctx.clip();
  if (avatar) {
    const side = Math.min(avatar.naturalWidth, avatar.naturalHeight) || 1;
    ctx.drawImage(avatar, (avatar.naturalWidth - side) / 2, (avatar.naturalHeight - side) / 2, side, side, cx - f.r, f.cy - f.r, f.r * 2, f.r * 2);
  }
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.strokeStyle = THEME.accent;
  ctx.beginPath();
  ctx.arc(cx, f.cy, f.r + 10, 0, Math.PI * 2);
  ctx.stroke();

  // Nom, genres, chiffres.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = THEME.os;
  const nameSize = fit(ctx, artist.artist_name, (s) => `800 ${s}px Unbounded, sans-serif`, f.row ? 92 : 110, w - 140);
  ctx.fillText(artist.artist_name, cx, f.name);
  const genres = (artist.genres?.length ? artist.genres : [...new Set((artist.tracks || []).flatMap((t) => genreTags(t.genre)))]).slice(0, 3);
  ctx.font = `500 ${f.row ? 30 : 34}px "DM Mono", monospace`;
  ctx.fillStyle = THEME.ambre;
  if (genres.length) ctx.fillText(genres.join('  ·  ').toUpperCase(), cx, f.name + nameSize * 0.55 + 14);
  const tracks = artist.tracks?.length || 0;
  const stats = [tracks && `${count(tracks)} titre${tracks > 1 ? 's' : ''}`, artist.followers_count ? `${count(artist.followers_count)} abonné${artist.followers_count > 1 ? 's' : ''}` : ''].filter(Boolean).join('   ·   ');
  ctx.font = `500 ${f.row ? 32 : 38}px "Instrument Sans", sans-serif`;
  ctx.fillStyle = THEME.brume;
  if (stats) ctx.fillText(stats, cx, f.name + nameSize * 0.55 + (f.row ? 66 : 78));

  // Le QR code et l'invitation.
  const tagline = 'Écoute et achète sa musique sur Kloud';
  if (f.row) {
    const size = f.qr;
    const x = 100;
    const y = h - size - 90;
    drawQr(ctx, matrix, x, y, size);
    ctx.textAlign = 'left';
    const tx = x + size + 44;
    ctx.fillStyle = THEME.os;
    fit(ctx, tagline, (s) => `700 ${s}px Unbounded, sans-serif`, 40, w - tx - 90);
    ctx.fillText(tagline, tx, y + size * 0.42);
    ctx.font = '500 30px "DM Mono", monospace';
    ctx.fillStyle = THEME.accent;
    ctx.fillText('Scanne pour écouter →', tx, y + size * 0.42 + 58);
    ctx.fillStyle = THEME.brume;
    fit(ctx, short(url), (s) => `500 ${s}px "DM Mono", monospace`, 26, w - tx - 90);
    ctx.fillText(short(url), tx, y + size * 0.42 + 106);
  } else {
    const size = f.qr;
    const y = h - size - 230;
    drawQr(ctx, matrix, cx - size / 2, y, size);
    ctx.fillStyle = THEME.os;
    fit(ctx, tagline, (s) => `700 ${s}px Unbounded, sans-serif`, 44, w - 160);
    ctx.fillText(tagline, cx, y - 60);
    ctx.font = '500 30px "DM Mono", monospace';
    ctx.fillStyle = THEME.accent;
    ctx.fillText('Scanne pour écouter', cx, y + size + 70);
    ctx.fillStyle = THEME.brume;
    fit(ctx, short(url), (s) => `500 ${s}px "DM Mono", monospace`, 28, w - 160);
    ctx.fillText(short(url), cx, y + size + 120);
  }
}

const fonts = () => Promise.race([
  Promise.all(['800 80px Unbounded', '700 40px Unbounded', '500 30px "DM Mono"', '500 30px "Instrument Sans"'].map((f) => document.fonts.load(f))),
  new Promise((r) => setTimeout(r, 2500)),
]).catch(() => {});

function CardTab({ artist, url }) {
  const toast = useToast();
  const canvas = useRef(null);
  const [format, setFormat] = useState('story');
  const [busy, setBusy] = useState(true);
  const [plain, setPlain] = useState(false); // photo refusée par son serveur (image « teintée ») : empreinte à la place
  const matrix = useMemo(() => qrMatrix(url), [url]);

  useEffect(() => {
    let alive = true;
    setBusy(true);
    (async () => {
      await fonts();
      // Photo introuvable ou refusée : l'empreinte de l'artiste prend sa place.
      const print = portrait(artist.user_id, 480);
      const avatar = (!plain && (await loadImage(artistAvatar(artist)))) || (await loadImage(print));
      if (!alive || !canvas.current) return;
      drawCard(canvas.current, FORMATS[format], { artist, url, avatar, matrix });
      setBusy(false);
    })();
    return () => {
      alive = false;
    };
  }, [format, artist, url, matrix, plain]);

  const blob = () => toBlob(canvas.current).catch((err) => {
    if (err?.name === 'SecurityError' && !plain) {
      setPlain(true);
      throw new Error('La photo ne peut pas être exportée : la carte utilise ton empreinte, réessaie.');
    }
    throw err;
  });
  const name = `kloud-${slug(artist.artist_name)}-${format}.png`;
  const download = () => blob().then((b) => save(b, name)).catch(toast.fail);
  const file = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  const send = () => blob().then((b) => navigator.share({ files: [new File([b], name, { type: 'image/png' })], title: `${artist.artist_name} sur Kloud`, url })).catch((err) => err?.name !== 'AbortError' && toast.fail(err));

  return (
    <div className="partage-carte">
      <div className="puces" role="group" aria-label="Format">
        {Object.entries(FORMATS).map(([id, f]) => (
          <button key={id} type="button" aria-pressed={format === id} onClick={() => setFormat(id)}>{f.label} <span className="mono">{f.ratio}</span></button>
        ))}
      </div>
      <div className={`partage-apercu ${format}`} aria-busy={busy}>
        <canvas ref={canvas} role="img" aria-label={`Carte ${FORMATS[format].label} de ${artist.artist_name}`} />
      </div>
      <div className="ligne">
        <button type="button" className="pill plein" onClick={download} disabled={busy}><DownIcon /> Télécharger l’image</button>
        {file && <button type="button" className="pill fil" onClick={send} disabled={busy}><ShareIcon /> Partager l’image</button>}
      </div>
      <p className="aide">PNG 1080 px, prêt pour Instagram, TikTok, WhatsApp. Le QR code mène à la page de l’artiste.</p>
    </div>
  );
}

function QrTab({ url, name }) {
  const toast = useToast();
  const png = () => {
    const matrix = qrMatrix(url);
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    drawQr(c.getContext('2d'), matrix, 0, 0, 1024);
    toBlob(c).then((b) => save(b, `kloud-${slug(name)}-qr.png`)).catch(toast.fail);
  };
  const svg = () => {
    const matrix = qrMatrix(url);
    const n = matrix.length + 8;
    const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${qrPath(matrix, 4)}" fill="#141110"/></svg>`;
    save(new Blob([text], { type: 'image/svg+xml' }), `kloud-${slug(name)}-qr.svg`);
  };
  return (
    <div className="partage-qr">
      <QrCode text={url} size={220} />
      <p className="aide">À imprimer sur un flyer, une affiche, un t-shirt, ou à afficher pendant un concert : il ouvre la page sur {short(url)}.</p>
      <div className="ligne">
        <button type="button" className="pill plein" onClick={png}><DownIcon /> PNG 1024 px</button>
        <button type="button" className="pill fil" onClick={svg}><DownIcon /> SVG (impression)</button>
      </div>
    </div>
  );
}

function LinkTab({ url, title }) {
  const toast = useToast();
  const text = `${title} : écoute et achète sur Kloud`;
  const e = encodeURIComponent;
  const networks = [
    ['WhatsApp', `https://wa.me/?text=${e(`${text} ${url}`)}`],
    ['X', `https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}`],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${e(url)}`],
    ['Telegram', `https://t.me/share/url?url=${e(url)}&text=${e(text)}`],
    ['E-mail', `mailto:?subject=${e(title)}&body=${e(`${text}\n${url}`)}`],
  ];
  const copy = () => navigator.clipboard?.writeText(url).then(() => toast.ok('Lien copié')).catch(() => toast.fail('Copie impossible sur ce navigateur'));
  return (
    <div className="partage-lien">
      <div className="partage-copie">
        <input className="saisie" value={url} readOnly aria-label="Lien de la page" onFocus={(ev) => ev.target.select()} />
        <button type="button" className="pill plein" onClick={copy}>Copier</button>
      </div>
      {typeof navigator.share === 'function' && <button type="button" className="pill fil" onClick={() => navigator.share({ title, url }).catch(() => {})}><ShareIcon /> Envoyer…</button>}
      <div className="puces reseaux">
        {networks.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noopener noreferrer">{label}</a>)}
      </div>
    </div>
  );
}

const TABS = [['carte', 'Carte'], ['qr', 'QR code'], ['lien', 'Lien']];

/** Le bouton « Partager » de la page artiste, et sa fenêtre. */
export function ShareArtist({ artist, className = 'pill fil' }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('carte');
  const url = shareUrl(`/artist/${artist.user_id}`);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><ShareIcon /> Partager</button>
      {open && (
        <Modal title={`Partager ${artist.artist_name}`} onClose={() => setOpen(false)} wide>
          <div className="partage">
            <Tabs tabs={TABS} value={tab} onChange={setTab} />
            {tab === 'carte' && <CardTab artist={artist} url={url} />}
            {tab === 'qr' && <QrTab url={url} name={artist.artist_name} />}
            {tab === 'lien' && <LinkTab url={url} title={`${artist.artist_name} sur Kloud`} />}
          </div>
        </Modal>
      )}
    </>
  );
}
