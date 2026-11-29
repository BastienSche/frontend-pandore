import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';

const run = promisify(execFile);
/**
 * Certaines pochettes du back sont en HEIC (photos d'iPhone) : ni Chrome ni la bibliothèque d'images ne
 * savent les lire. Sur Mac, l'outil système `sips` les convertit en JPEG ; ailleurs, la pochette générée reste.
 */
async function decodeHeic(buffer, key) {
  if (process.platform !== 'darwin') throw new Error('HEIC non pris en charge ici');
  const input = join(tmpdir(), `kloud-${key}.heic`);
  const output = join(tmpdir(), `kloud-${key}.jpg`);
  try {
    await writeFile(input, buffer);
    await run('sips', ['-s', 'format', 'jpeg', input, '--out', output], { timeout: 15000 });
    return await readFile(output);
  } finally {
    await Promise.all([rm(input, { force: true }), rm(output, { force: true })]);
  }
}

/* Sécurité : les pochettes viennent de n'importe quel artiste. On n'accepte que des images courantes,
   de taille raisonnable, avant de les confier au décodeur (sharp / libvips). Pas de SVG ni de formats exotiques. */
const MAX_COVER = 25 * 1024 * 1024;
const head = (b) => b.subarray(0, 12);
const kindOf = (b) => {
  const h = head(b);
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return 'jpeg';
  if (h.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (/^....ftyp(heic|heix|mif1|msf1|hevc)/.test(h.toString('latin1'))) return 'heic';
  return null;
};

/**
 * Pochettes réduites. Le back de Kloud sert les images d'origine (souvent 4 à 6 Mo chacune) : une page
 * qui en montre quarante en téléchargerait 200 Mo, ce qui fait ramer les scènes 3D et tomber les téléphones.
 * `/api/files/covers/<id>?w=512` est donc servi ici : l'image d'origine est demandée au back une fois,
 * réduite à 512 pixels de large, et gardée en cache sur le disque (node_modules/.cache/kloud-covers).
 * Sans `?w=`, la requête part telle quelle vers le back.
 */
function covers(target) {
  const dir = join(process.cwd(), 'node_modules', '.cache', 'kloud-covers');
  const pending = new Map();
  // Le back renvoie des erreurs passagères quand on lui demande trop d'images d'un coup :
  // quatre téléchargements à la fois au plus, et une seconde tentative.
  let active = 0;
  const waiting = [];
  const slot = () => (active < 4 ? (active += 1, Promise.resolve()) : new Promise((r) => waiting.push(r)));
  const release = () => (waiting.length ? waiting.shift()() : (active -= 1));
  const download = async (id) => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await slot();
      try {
        const up = await fetch(`${target}/api/files/covers/${id}`, { signal: AbortSignal.timeout(20000) });
        if (Number(up.headers.get('content-length')) > MAX_COVER) throw Object.assign(new Error('trop lourde'), { status: 413 });
        if (up.ok) {
          const buf = Buffer.from(await up.arrayBuffer());
          if (buf.length > MAX_COVER) throw Object.assign(new Error('trop lourde'), { status: 413 });
          return buf;
        }
        if (up.status === 404) throw Object.assign(new Error('absente'), { status: 404 });
      } catch (err) {
        if (err.status === 404 || err.status === 413) throw err;
      } finally {
        release();
      }
      await new Promise((r) => setTimeout(r, 800));
    }
    throw Object.assign(new Error('upstream'), { status: 502 });
  };
  const handler = async (req, res, next) => {
    const m = /^\/api\/files\/covers\/([A-Za-z0-9_-]+)\?(?:.*&)?w=(\d+)/.exec(req.url || '');
    if (!m || req.method !== 'GET') return next();
    const width = Math.min(1024, Math.max(64, Number(m[2])));
    const key = createHash('sha1').update(`${m[1]}:${width}`).digest('hex');
    const file = join(dir, `${key}.jpg`);
    try {
      let body = await readFile(file).catch(() => null);
      if (!body) {
        if (!pending.has(key)) {
          pending.set(key, (async () => {
            let original = await download(m[1]);
            const { default: sharp } = await import('sharp');
            const kind = kindOf(original);
            if (!kind) throw Object.assign(new Error('format refusé'), { status: 415 });
            if (kind === 'heic') original = await decodeHeic(original, key);
            // 40 mégapixels au plus : une image géante (« bombe ») ne peut pas saturer la mémoire.
            const out = await sharp(original, { limitInputPixels: 40e6, failOn: 'error' }).rotate().resize({ width, height: width, fit: 'cover', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
            await mkdir(dir, { recursive: true });
            await writeFile(file, out);
            return out;
          })().finally(() => setTimeout(() => pending.delete(key), 1000)));
        }
        body = await pending.get(key);
      }
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(body);
    } catch (err) {
      res.statusCode = err.status || 502;
      res.end();
    }
  };
  return {
    name: 'kloud-covers',
    // Pas de valeur de retour : Vite prendrait la fonction renvoyée pour un crochet à appeler après coup.
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

/**
 * En-têtes de sécurité des serveurs d'essais. Partout : pas de détection de type, pas d'affichage dans un
 * cadre d'un autre site, adresse d'origine réduite, capteurs coupés. En aperçu (la version compilée, celle
 * qu'on partage par tunnel), une politique de contenu stricte : scripts du site seulement, pas de plugin.
 * Le développement n'en a pas : Vite y injecte du code à la volée.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
// Les adresses de cette machine, en IPv4 et en IPv6 (les navigateurs joignent « localhost » par l'une ou l'autre).
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** Écoute sur toutes les adresses (IPv4 et IPv6), mais coupe aussitôt toute connexion venue d'une autre machine. */
const localOnly = (httpServer) => httpServer?.on('connection', (socket) => !LOOPBACK.has(socket.remoteAddress) && socket.destroy());

function headers() {
  const common = (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  };
  return {
    name: 'kloud-headers',
    configureServer(server) {
      localOnly(server.httpServer);
      server.middlewares.use((req, res, next) => (common(res), next()));
    },
    configurePreviewServer(server) {
      localOnly(server.httpServer);
      server.middlewares.use((req, res, next) => {
        common(res);
        res.setHeader('Content-Security-Policy', CSP);
        next();
      });
    },
  };
}

/**
 * Le front appelle `/api/...` sur sa propre origine, comme le site officiel derrière Caddy.
 * En développement et en aperçu, Vite relaie ces appels vers le back de Kloud (`KLOUD_API_TARGET`).
 * Hébergé ailleurs sans relais, indiquer l'adresse complète du back avec `VITE_API_URL`.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const relay = {
    target: env.KLOUD_API_TARGET || 'https://kloud-music.fr',
    changeOrigin: true,
    secure: true,
    configure(proxy) {
      // essais s'identifie par jeton (en-tête Authorization) : aucun cookie n'est relayé.
      proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('cookie'));
      proxy.on('proxyRes', (proxyRes) => delete proxyRes.headers['set-cookie']);
    },
  };
  const proxy = { '/api': relay, '/avatars': relay };
  // En développement, une modification recharge la page entière. Le remplacement à chaud de React
  // casse les contextes partagés (lecteur, session) et laissait la page blanche jusqu'au rechargement.
  const fullReload = {
    name: 'kloud-full-reload',
    handleHotUpdate({ server }) {
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
  return {
    plugins: [react(), fullReload, headers(), covers(relay.target)],
    // Seulement cette machine : le serveur de développement sert les sources et ne doit pas être joignable depuis
    // le réseau (voir localOnly). Pour un téléphone, passer par l'aperçu et un tunnel, à la demande.
    server: { port: 5174, proxy, host: '::' },
    // `npm run build && npx vite preview` sert la version compilée ; les hôtes ci-dessous permettent
    // de la partager par un tunnel temporaire (cloudflared, ngrok).
    preview: { port: 4174, proxy, host: '::', allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.ngrok.app'] },
  };
});
