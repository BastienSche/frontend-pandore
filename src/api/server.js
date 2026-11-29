/**
 * Le serveur d'essais. Il tourne dans le navigateur et ne parle à personne.
 *
 * Il reprend les chemins, les corps et les règles métier de l'API Kloud (docs/REFONTE_FRONTEND.md) :
 * prix en centimes, quatre cas de prix, fichier complet réservé au propriétaire, commission de 5 %,
 * cagnotte créditée à la vente, retrait à partir de 10 €, concours classé sur le net vendeur.
 * Le jour où l'on branche le vrai serveur, seul `src/api/client.js` change.
 *
 * Trois routes n'existent qu'ici, parce qu'elles remplacent Stripe : `/checkout/:id`, `/checkout/:id/pay`
 * et `/checkout/:id/cancel`.
 */
import { db, save, uid, now, dayOf, today, putFile } from './db.js';
import { scramble } from './seed.js';

export class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `Erreur ${status}`);
    this.status = status;
  }
}
const fail = (status, detail) => {
  throw new ApiError(status, detail);
};

const FEE = 0.05;
const MIN_PAYOUT = 1000;
const routes = [];
function on(method, path, fn) {
  const keys = [];
  const re = new RegExp(`^${path.replace(/:[a-z_]+/gi, (m) => (keys.push(m.slice(1)), '([^/]+)'))}$`);
  routes.push({ method, re, keys, fn });
}

export async function handle(method, path, { query = {}, body = null, token = '' } = {}) {
  for (const r of routes) {
    const m = r.method === method && path.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const session = db.sessions.find((s) => s.token === token);
    const user = session ? db.users.find((u) => u.user_id === session.user_id) || null : null;
    const out = await r.fn({ params, query, body: body || {}, user, token });
    if (method !== 'GET') save();
    return JSON.parse(JSON.stringify(out === undefined ? { ok: true } : out));
  }
  return fail(404, 'Not found');
}

/* ---------- aides ---------- */
const need = (user) => user || fail(401, 'Not authenticated');
const needArtist = (user) => (need(user).role === 'artist' ? user : fail(403, 'Rôle artiste requis'));
const needAdmin = (user) => (need(user).is_admin ? user : fail(403, 'Admin only'));
const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const cents = (v) => Math.max(0, Math.round(Number(v) || 0));
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const log = (type, detail) => db.logs.push({ log_id: uid('txe'), type, detail, created_at: now() });
const notify = (user_id, type, title, body, link) => db.notifications.push({ notification_id: uid('notif'), user_id, type, title, body, link, read: false, created_at: now() });
const byDate = (a, b) => b.created_at.localeCompare(a.created_at);

const me = (u) => ({ user_id: u.user_id, email: u.email, name: u.name, picture: u.picture || '', role: u.role, artist_name: u.artist_name, created_at: u.created_at, is_admin: Boolean(u.is_admin) });
const followers = (id) => db.follows.filter((f) => f.artist_id === id).length;
// Liste blanche : ce qui sort d'un compte artiste est public, donc ni e-mail ni rien de bancaire.
const artistOut = (u) => ({ user_id: u.user_id, artist_name: u.artist_name || u.name, picture: u.picture || '', avatar_url: u.picture || '', role: 'artist', created_at: u.created_at, followers_count: followers(u.user_id) });
const likes = (type, id) => db.likes.filter((l) => l.item_type === type && l.item_id === id).length;
const listed = (t) => t.status === 'published' && Boolean(t.file_url);
const trackOut = (t, full = false) => ({ ...t, file_url: full ? t.file_url : null, likes_count: likes('track', t.track_id) });
const albumOut = (a) => ({ ...a, likes_count: likes('album', a.album_id) });
const findTrack = (id) => db.tracks.find((t) => t.track_id === id);
const findAlbum = (id) => db.albums.find((a) => a.album_id === id);

/** Ce que l'utilisateur peut lire en entier : ses achats, les titres des albums achetés, ses propres titres. */
function owned(user) {
  const tracks = new Set();
  const albums = new Set();
  if (!user) return { tracks, albums };
  for (const p of db.purchases) {
    if (p.user_id !== user.user_id) continue;
    if (p.item_type === 'track') tracks.add(p.item_id);
    else {
      albums.add(p.item_id);
      findAlbum(p.item_id)?.track_ids.forEach((id) => tracks.add(id));
    }
  }
  for (const t of db.tracks) if (t.artist_id === user.user_id || user.is_admin) tracks.add(t.track_id);
  return { tracks, albums };
}
const bought = (user, type, id) => db.purchases.some((p) => p.user_id === user.user_id && p.item_type === type && p.item_id === id);

function priceOf(item) {
  const libre = Boolean(item.is_free_price);
  return { libre, price: cents(item.price), min: libre ? cents(item.min_price) : 0 };
}

function findItem(type, id) {
  const item = type === 'album' ? findAlbum(id) : type === 'track' ? findTrack(id) : null;
  if (!item || item.status !== 'published') fail(404, 'Contenu introuvable');
  return item;
}

function guardPurchase(user, type, item) {
  if (item.artist_id === user.user_id) fail(400, 'Tu ne peux pas acheter ton propre contenu');
  const id = type === 'album' ? item.album_id : item.track_id;
  if (bought(user, type, id) || (type === 'track' && owned(user).tracks.has(id))) fail(400, 'Already purchased');
  return id;
}

function settle(user, type, item, amount, session_id = null) {
  const id = type === 'album' ? item.album_id : item.track_id;
  const fee = Math.round(amount * FEE);
  db.purchases.push({ purchase_id: uid('purchase'), user_id: user.user_id, item_type: type, item_id: id, seller_id: item.artist_id, amount_cents: amount, platform_fee_cents: fee, seller_net_cents: amount - fee, session_id, created_at: now() });
  if (!amount) return log('library_add', `${user.name} · ${item.title}`);
  db.payments.push({ txn_id: uid('txn'), session_id, status: 'paid', amount_cents: amount, platform_fee_cents: fee, seller_net_cents: amount - fee, buyer_id: user.user_id, buyer_name: user.name, seller_id: item.artist_id, seller_name: item.artist_name, item_type: type, item_id: id, item_title: item.title, created_at: now() });
  db.ledger.push({ entry_id: uid('wle'), artist_id: item.artist_id, amount_cents: amount - fee, kind: 'sale', label: item.title, created_at: now() });
  notify(item.artist_id, 'sale', 'Nouvelle vente', `${item.title} vient d’être acheté (${((amount - fee) / 100).toFixed(2)}€ pour toi).`, '/artist-dashboard');
  return log('checkout_paid', `${user.name} · ${item.title} · ${(amount / 100).toFixed(2)}€`);
}

const balance = (artistId) => db.ledger.filter((e) => e.artist_id === artistId).reduce((n, e) => n + e.amount_cents, 0);

async function shrink(file, size = 640) {
  if (!(file instanceof Blob) || !file.type.startsWith('image/')) fail(400, 'Image attendue');
  if (file.size > 8 * 1024 * 1024) fail(413, 'Image trop lourde (8 Mo maximum)');
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.84);
}

const lastDays = (n) => Array.from({ length: n }, (_, i) => dayOf(new Date(Date.now() - (n - 1 - i) * 864e5).toISOString()));
const sumBy = (list, key, value = () => 1) => list.reduce((m, x) => m.set(key(x), (m.get(key(x)) || 0) + value(x)), new Map());

/* ---------- comptes ---------- */
function openSession(u) {
  const token = uid('tok');
  db.sessions.push({ token, user_id: u.user_id, created_at: now() });
  return { token, access_token: token, refresh_token: uid('ref'), expires_in: 3600, user: me(u) };
}

on('POST', '/auth/register', ({ body }) => {
  const email = cleanEmail(body.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Adresse e-mail invalide');
  if (String(body.password || '').length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
  if (!text(body.name)) fail(400, 'Indique ton nom');
  if (db.users.some((u) => u.email === email)) fail(400, 'Email already registered');
  const artist = text(body.artist_name, 60);
  db.users.push({ user_id: uid('user'), email, name: text(body.name, 80), picture: '', role: artist ? 'artist' : 'user', artist_name: artist || null, is_admin: false, password: scramble(body.password), bio: '', genres: [], links: [], connect: false, created_at: now() });
  db.signups.push({ day: today() });
  return { registered: true };
});
on('POST', '/auth/login', ({ body }) => {
  const u = db.users.find((x) => x.email === cleanEmail(body.email));
  if (!u || u.password !== scramble(body.password)) fail(401, 'Invalid credentials');
  return openSession(u);
});
on('GET', '/auth/me', ({ user }) => me(need(user)));
on('POST', '/auth/logout', ({ token }) => {
  db.sessions = db.sessions.filter((s) => s.token !== token);
});
on('GET', '/auth/google/status', () => ({ configured: true }));
// Pas de Google ici : on ouvre directement un compte de démonstration, par le même chemin de retour.
on('GET', '/auth/google/login', () => {
  let u = db.users.find((x) => x.email === 'google@kloud.test');
  if (!u) {
    u = { user_id: uid('user'), email: 'google@kloud.test', name: 'Compte Google (démo)', picture: '', role: 'user', artist_name: null, is_admin: false, password: '', bio: '', genres: [], links: [], connect: false, created_at: now() };
    db.users.push(u);
    save();
  }
  const s = openSession(u);
  save();
  return { url: `/auth/callback#access_token=${s.token}&refresh_token=${s.refresh_token}` };
});
on('POST', '/auth/forgot-password', ({ body }) => {
  const u = db.users.find((x) => x.email === cleanEmail(body.email));
  if (!u) return { sent: true };
  const token = uid('reset');
  db.resets.push({ token, user_id: u.user_id, created_at: now() });
  // Aucun e-mail ne part d'essais : le lien est renvoyé pour être affiché à l'écran.
  return { sent: true, demo_reset_url: `/reset-password?token=${token}` };
});
on('POST', '/auth/reset-password', ({ body }) => {
  const r = db.resets.find((x) => x.token === body.token);
  if (!r) fail(400, 'Lien expiré ou déjà utilisé');
  if (String(body.new_password || '').length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
  db.users.find((u) => u.user_id === r.user_id).password = scramble(body.new_password);
  db.resets = db.resets.filter((x) => x !== r);
});
on('PUT', '/auth/role', ({ user, query }) => {
  need(user);
  if (query.new_role !== 'artist') fail(400, 'Le rôle artiste ne peut pas être retiré');
  const name = text(query.artist_name, 60);
  if (!name) fail(400, 'Choisis un nom d’artiste');
  Object.assign(user, { role: 'artist', artist_name: name, bio: user.bio || '', genres: user.genres || [], links: user.links || [] });
  db.tracks.forEach((t) => t.artist_id === user.user_id && (t.artist_name = name));
  return me(user);
});
on('PUT', '/users/me', async ({ user, body }) => {
  need(user);
  if (body.name !== undefined) user.name = text(body.name, 80) || user.name;
  if (body.picture instanceof Blob) user.picture = await shrink(body.picture, 320);
  if (typeof body.picture === 'string') user.picture = /^\/avatars\/mask-\d+\.jpg$/.test(body.picture) ? body.picture : ''; // un masque fourni, ou rien
  if (body.new_password) {
    if (user.password && user.password !== scramble(body.current_password)) fail(400, 'Mot de passe actuel incorrect');
    if (String(body.new_password).length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
    user.password = scramble(body.new_password);
  }
  return me(user);
});
const DEFAULTS = { autoplay: true, normalize_volume: true, high_quality_streaming: true, notifications_new_releases: true, notifications_recommendations: true, notifications_purchases: true, notifications_likes: true, privacy_share_listening_activity: false, privacy_personalized_ads: false };
on('GET', '/users/me/settings', ({ user }) => ({ ...DEFAULTS, ...(db.settings[need(user).user_id] || {}) }));
on('PUT', '/users/me/settings', ({ user, body }) => {
  const next = { ...DEFAULTS, ...(db.settings[need(user).user_id] || {}) };
  for (const k of Object.keys(DEFAULTS)) if (typeof body[k] === 'boolean') next[k] = body[k];
  db.settings[user.user_id] = next;
  return next;
});

/* ---------- catalogue ---------- */
on('GET', '/public/stats', () => ({ users_count: db.users.length, artists_count: db.users.filter((u) => u.role === 'artist').length, tracks_count: db.tracks.filter(listed).length }));
on('GET', '/tracks', ({ user, query }) => {
  const mine = owned(user).tracks;
  if (query.ids) {
    return String(query.ids).split(',').map(findTrack).filter((t) => t && (listed(t) || mine.has(t.track_id))).map((t) => trackOut(t, mine.has(t.track_id)));
  }
  let list = db.tracks.filter(listed).sort(byDate);
  if (query.genre) list = list.filter((t) => t.genre === query.genre);
  const skip = Number(query.skip) || 0;
  return list.slice(skip, skip + (Number(query.limit) || 50)).map((t) => trackOut(t));
});
on('GET', '/tracks/:id', ({ user, params }) => {
  const t = findTrack(params.id);
  const mine = owned(user).tracks.has(params.id);
  if (!t || !(listed(t) || mine)) fail(404, 'Track not found');
  return trackOut(t, mine);
});
on('GET', '/albums', ({ query }) => db.albums.filter((a) => a.status === 'published').sort(byDate).slice(0, Number(query.limit) || 50).map(albumOut));
on('GET', '/albums/:id', ({ user, params }) => {
  const a = findAlbum(params.id);
  if (!a || !(a.status === 'published' || a.artist_id === user?.user_id || user?.is_admin)) fail(404, 'Album not found');
  return albumOut(a);
});
on('GET', '/artists', ({ query }) => db.users.filter((u) => u.role === 'artist').slice(0, Number(query.limit) || 50).map(artistOut));
on('GET', '/artists/:id', ({ params }) => {
  const u = db.users.find((x) => x.user_id === params.id && x.role === 'artist');
  if (!u) fail(404, 'Artist not found');
  return { ...artistOut(u), bio: u.bio || '', links: u.links || [], genres: u.genres || [], tracks: db.tracks.filter((t) => t.artist_id === u.user_id && listed(t)).sort(byDate).map((t) => trackOut(t)), albums: db.albums.filter((a) => a.artist_id === u.user_id && a.status === 'published').map(albumOut) };
});
on('GET', '/search', ({ query }) => {
  const q = text(query.q).toLowerCase();
  if (!q) return { tracks: [], albums: [], artists: [] };
  const has = (...fields) => fields.some((f) => String(f || '').toLowerCase().includes(q));
  const limit = Number(query.limit) || 20;
  return {
    tracks: db.tracks.filter((t) => listed(t) && has(t.title, t.artist_name, t.genre)).slice(0, limit).map((t) => trackOut(t)),
    albums: db.albums.filter((a) => a.status === 'published' && has(a.title, a.artist_name)).slice(0, limit).map(albumOut),
    artists: db.users.filter((u) => u.role === 'artist' && has(u.artist_name, u.name)).slice(0, limit).map(artistOut),
  };
});
on('POST', '/plays', ({ query }) => {
  const t = findTrack(query.track_id);
  if (!t) return { recorded: false };
  t.play_count = (t.play_count || 0) + 1;
  const row = db.plays.find((p) => p.track_id === t.track_id && p.day === today());
  if (row) row.count += 1;
  else db.plays.push({ track_id: t.track_id, artist_id: t.artist_id, day: today(), count: 1 });
  return { recorded: true };
});

/* ---------- j'aime, abonnements ---------- */
const likedIds = (user, type) => (user ? db.likes.filter((l) => l.user_id === user.user_id && l.item_type === type).map((l) => l.item_id) : []);
on('GET', '/likes/state', ({ user }) => ({ tracks: likedIds(user, 'track'), albums: likedIds(user, 'album'), artists: likedIds(user, 'artist') }));
on('GET', '/likes', ({ user }) => {
  const mine = db.likes.filter((l) => l.user_id === need(user).user_id).sort(byDate);
  const full = owned(user).tracks;
  return { tracks: mine.filter((l) => l.item_type === 'track').map((l) => findTrack(l.item_id)).filter((t) => t && listed(t)).map((t) => trackOut(t, full.has(t.track_id))), albums: mine.filter((l) => l.item_type === 'album').map((l) => findAlbum(l.item_id)).filter(Boolean).map(albumOut), artists: mine.filter((l) => l.item_type === 'artist').map((l) => db.users.find((u) => u.user_id === l.item_id && u.role === 'artist')).filter(Boolean).map(artistOut) };
});
on('POST', '/likes', ({ user, body }) => {
  need(user);
  const artist = body.item_type === 'artist' ? db.users.find((u) => u.user_id === body.item_id && u.role === 'artist') : null;
  // Un artiste se lit comme un contenu : son nom fait le titre, et c'est lui qu'on prévient.
  const item = artist ? { title: artist.artist_name, artist_id: artist.user_id } : body.item_type === 'album' ? findAlbum(body.item_id) : body.item_type === 'track' ? findTrack(body.item_id) : null;
  if (!item) fail(404, 'Contenu introuvable');
  if (!db.likes.some((l) => l.user_id === user.user_id && l.item_type === body.item_type && l.item_id === body.item_id)) {
    db.likes.push({ user_id: user.user_id, item_type: body.item_type, item_id: body.item_id, created_at: now() });
    if (item.artist_id !== user.user_id) notify(item.artist_id, 'like', 'Nouveau j’aime', `${user.name} aime ${item.title}.`, '/artist-dashboard');
  }
  return { liked: true };
});
on('DELETE', '/likes', ({ user, query }) => {
  need(user);
  db.likes = db.likes.filter((l) => !(l.user_id === user.user_id && l.item_type === query.item_type && l.item_id === query.item_id));
  return { liked: false };
});
on('GET', '/follows/state', ({ user }) => ({ artists: user ? db.follows.filter((f) => f.user_id === user.user_id).map((f) => f.artist_id) : [] }));
on('GET', '/follows', ({ user }) => db.follows.filter((f) => f.user_id === need(user).user_id).map((f) => db.users.find((u) => u.user_id === f.artist_id)).filter(Boolean).map(artistOut));
on('POST', '/follows', ({ user, body }) => {
  need(user);
  const artist = db.users.find((u) => u.user_id === body.artist_id && u.role === 'artist');
  if (!artist) fail(404, 'Artist not found');
  if (artist.user_id === user.user_id) fail(400, 'Tu ne peux pas te suivre toi-même');
  if (!db.follows.some((f) => f.user_id === user.user_id && f.artist_id === artist.user_id)) {
    db.follows.push({ user_id: user.user_id, artist_id: artist.user_id, created_at: now() });
    notify(artist.user_id, 'follow', 'Nouvel abonné', `${user.name} te suit.`, '/artist-dashboard');
  }
  return { following: true };
});
on('DELETE', '/follows', ({ user, query }) => {
  need(user);
  db.follows = db.follows.filter((f) => !(f.user_id === user.user_id && f.artist_id === query.artist_id));
  return { following: false };
});

/* ---------- achats ---------- */
on('GET', '/purchases/library', ({ user }) => {
  const mine = db.purchases.filter((p) => p.user_id === need(user).user_id).sort(byDate);
  const fromAlbums = new Set(mine.filter((p) => p.item_type === 'album').flatMap((p) => findAlbum(p.item_id)?.track_ids || []));
  const direct = mine.filter((p) => p.item_type === 'track').map((p) => p.item_id);
  const ids = [...new Set([...direct, ...fromAlbums])];
  return {
    tracks: ids.map(findTrack).filter(Boolean).map((t) => ({ ...trackOut(t, true), via_album: !direct.includes(t.track_id) })),
    albums: mine.filter((p) => p.item_type === 'album').map((p) => findAlbum(p.item_id)).filter(Boolean).map(albumOut),
    purchases: mine,
  };
});
on('POST', '/purchases/library', ({ user, body }) => {
  need(user);
  const item = findItem(body.item_type, body.item_id);
  guardPurchase(user, body.item_type, item);
  const { libre, price, min } = priceOf(item);
  if ((!libre && price > 0) || (libre && min > 0)) fail(400, 'Ce contenu est payant : passe par le paiement');
  settle(user, body.item_type, item, 0);
  return { added: true };
});
on('POST', '/purchases/checkout', ({ user, body }) => {
  need(user);
  const item = findItem(body.item_type, body.item_id);
  const id = guardPurchase(user, body.item_type, item);
  const { libre, price, min } = priceOf(item);
  const amount = libre ? cents(body.amount_cents) : price;
  if (amount <= 0) fail(400, 'Ce contenu est gratuit : ajoute-le directement à ta bibliothèque');
  if (libre && amount < min) fail(400, `Montant minimum : ${(min / 100).toFixed(2)}€`);
  const session_id = `cs_test_${uid('k').slice(2)}`;
  db.checkouts.push({ session_id, user_id: user.user_id, item_type: body.item_type, item_id: id, amount_cents: amount, status: 'open', created_at: now() });
  log('checkout_created', `${user.name} · ${item.title} · ${(amount / 100).toFixed(2)}€`);
  return { url: `/paiement?session_id=${session_id}`, session_id };
});
const checkoutOf = (user, id) => db.checkouts.find((c) => c.session_id === id && c.user_id === need(user).user_id) || fail(404, 'Session de paiement introuvable');
on('GET', '/purchases/status/:id', ({ user, params }) => {
  const c = checkoutOf(user, params.id);
  return { status: c.status, payment_status: c.status === 'paid' ? 'paid' : 'unpaid', item_type: c.item_type, item_id: c.item_id, amount_cents: c.amount_cents };
});
on('GET', '/checkout/:id', ({ user, params }) => {
  const c = checkoutOf(user, params.id);
  const item = c.item_type === 'album' ? findAlbum(c.item_id) : findTrack(c.item_id);
  const fee = Math.round(c.amount_cents * FEE);
  return { ...c, title: item?.title, artist_name: item?.artist_name, cover_url: item?.cover_url, cover_id: c.item_type === 'track' ? item?.album_id || c.item_id : c.item_id, platform_fee_cents: fee, seller_net_cents: c.amount_cents - fee };
});
on('POST', '/checkout/:id/pay', ({ user, params }) => {
  const c = checkoutOf(user, params.id);
  if (c.status !== 'open') fail(400, 'Cette session est déjà terminée');
  const item = findItem(c.item_type, c.item_id);
  guardPurchase(user, c.item_type, item);
  settle(user, c.item_type, item, c.amount_cents, c.session_id);
  c.status = 'paid';
  return { url: `/library?session_id=${c.session_id}` };
});
on('POST', '/checkout/:id/cancel', ({ user, params }) => {
  const c = checkoutOf(user, params.id);
  if (c.status === 'open') c.status = 'canceled';
  return { url: '/browse' };
});

/* ---------- playlists ---------- */
const playlistOf = (user, id) => {
  const p = db.playlists.find((x) => x.playlist_id === id) || fail(404, 'Playlist introuvable');
  return p.user_id === need(user).user_id ? p : fail(403, 'Cette playlist est privée');
};
on('GET', '/playlists', ({ user }) => db.playlists.filter((p) => p.user_id === need(user).user_id).sort(byDate));
on('POST', '/playlists', ({ user, body }) => {
  if (!text(body.name)) fail(400, 'Donne un nom à la playlist');
  const p = { playlist_id: uid('playlist'), user_id: need(user).user_id, name: text(body.name, 80), description: text(body.description, 300), track_ids: [], created_at: now() };
  db.playlists.push(p);
  return p;
});
on('GET', '/playlists/:id', ({ user, params }) => {
  const p = playlistOf(user, params.id);
  const full = owned(user).tracks;
  return { ...p, tracks: p.track_ids.map(findTrack).filter((t) => t && (listed(t) || full.has(t.track_id))).map((t) => trackOut(t, full.has(t.track_id))) };
});
on('PUT', '/playlists/:id', ({ user, params, body }) => {
  const p = playlistOf(user, params.id);
  if (body.name !== undefined) p.name = text(body.name, 80) || p.name;
  if (body.description !== undefined) p.description = text(body.description, 300);
  return p;
});
on('DELETE', '/playlists/:id', ({ user, params }) => {
  const p = playlistOf(user, params.id);
  db.playlists = db.playlists.filter((x) => x !== p);
});
on('POST', '/playlists/:id/tracks', ({ user, params, body }) => {
  const p = playlistOf(user, params.id);
  if (!findTrack(body.track_id)) fail(404, 'Track not found');
  if (!p.track_ids.includes(body.track_id)) p.track_ids.push(body.track_id);
  return p;
});
on('PUT', '/playlists/:id/tracks', ({ user, params, body }) => {
  const p = playlistOf(user, params.id);
  const wanted = (body.track_ids || []).filter((id) => p.track_ids.includes(id));
  p.track_ids = [...wanted, ...p.track_ids.filter((id) => !wanted.includes(id))];
  return p;
});
on('DELETE', '/playlists/:id/tracks/:track', ({ user, params }) => {
  const p = playlistOf(user, params.id);
  p.track_ids = p.track_ids.filter((id) => id !== params.track);
  return p;
});

/* ---------- espace artiste ---------- */
const TRACK_FIELDS = ['title', 'genre', 'description', 'producer', 'beatmaker', 'mix_version', 'key', 'isrc', 'release_date', 'availability'];
function applyTrack(t, body) {
  for (const k of TRACK_FIELDS) if (body[k] !== undefined) t[k] = text(body[k], k === 'description' ? 2000 : 120);
  if (body.price !== undefined) t.price = cents(body.price);
  if (body.is_free_price !== undefined) t.is_free_price = Boolean(body.is_free_price);
  if (body.min_price !== undefined) t.min_price = body.min_price === null || body.min_price === '' ? null : cents(body.min_price);
  if (body.bpm !== undefined) t.bpm = Number(body.bpm) || null;
  if (body.mastering !== undefined) t.mastering = body.mastering && (body.mastering.engineer || body.mastering.studio || body.mastering.details) ? { engineer: text(body.mastering.engineer, 80), studio: text(body.mastering.studio, 80), details: text(body.mastering.details, 300) } : null;
  if (Array.isArray(body.splits)) t.splits = body.splits.filter((x) => x?.party).slice(0, 8).map((x) => ({ party: text(x.party, 80), role: text(x.role, 60), percent: Math.min(100, Math.max(0, Number(x.percent) || 0)) }));
  if (body.preview_start_time !== undefined) t.preview_start_time = Math.max(0, Math.round(Number(body.preview_start_time) || 0));
  if (body.preview_duration_sec !== undefined) t.preview_duration = clampInt(body.preview_duration_sec, 5, 60, 15);
  if (body.duration_sec !== undefined) t.duration = Math.round(Number(body.duration_sec)) || t.duration;
  for (const k of ['file_url', 'preview_url', 'cover_url']) if (body[k] !== undefined) t[k] = body[k] || null;
  if (body.album_id !== undefined) {
    const album = body.album_id ? db.albums.find((a) => a.album_id === body.album_id && a.artist_id === t.artist_id) : null;
    db.albums.forEach((a) => a !== album && (a.track_ids = a.track_ids.filter((id) => id !== t.track_id)));
    if (album && !album.track_ids.includes(t.track_id)) album.track_ids.push(t.track_id);
    t.album_id = album ? album.album_id : null;
  }
  if (t.is_free_price) t.price = 0;
  if (!t.title) fail(400, 'Le titre est obligatoire');
}
const clampInt = (v, a, b, d) => Math.min(b, Math.max(a, Math.round(Number(v)) || d));
const myTrack = (user, id) => {
  const t = findTrack(id) || fail(404, 'Track not found');
  return t.artist_id === need(user).user_id || user.is_admin ? t : fail(403, 'Ce titre n’est pas à toi');
};
const myAlbum = (user, id) => {
  const a = findAlbum(id) || fail(404, 'Album not found');
  return a.artist_id === need(user).user_id || user.is_admin ? a : fail(403, 'Cet album n’est pas à toi');
};

on('GET', '/artist/tracks', ({ user }) => db.tracks.filter((t) => t.artist_id === needArtist(user).user_id).sort(byDate).map((t) => trackOut(t, true)));
on('GET', '/artist/albums', ({ user }) => db.albums.filter((a) => a.artist_id === needArtist(user).user_id).sort(byDate).map(albumOut));
on('POST', '/upload/audio', async ({ user, body }) => {
  needArtist(user);
  if (!(body.file instanceof Blob) || !body.file.type.startsWith('audio/')) fail(400, 'Fichier audio attendu');
  if (body.file.size > 200 * 1024 * 1024) fail(413, 'Fichier trop lourd (200 Mo maximum)');
  const key = uid('audio');
  await putFile(key, body.file);
  return { file_url: `idb://${key}`, preview_url: `idb://${key}` };
});
on('POST', '/upload/cover', async ({ user, body }) => ({ cover_url: (need(user), await shrink(body.file)) }));
on('POST', '/tracks', ({ user, body }) => {
  needArtist(user);
  const t = { track_id: uid('track'), artist_id: user.user_id, artist_name: user.artist_name, album_id: null, title: '', price: 0, is_free_price: false, min_price: null, duration: null, preview_url: null, preview_start_time: 0, preview_duration: 15, file_url: null, cover_url: null, genre: '', description: '', bpm: null, key: null, mix_version: null, producer: null, beatmaker: null, mastering: null, splits: [], status: 'draft', play_count: 0, created_at: now() };
  applyTrack(t, body);
  db.tracks.push(t);
  return trackOut(t, true);
});
on('PUT', '/tracks/:id', ({ user, params, body }) => {
  const t = myTrack(user, params.id);
  applyTrack(t, body);
  return trackOut(t, true);
});
function removeTrack(t) {
  db.tracks = db.tracks.filter((x) => x !== t);
  db.albums.forEach((a) => (a.track_ids = a.track_ids.filter((id) => id !== t.track_id)));
  db.playlists.forEach((p) => (p.track_ids = p.track_ids.filter((id) => id !== t.track_id)));
  db.likes = db.likes.filter((l) => !(l.item_type === 'track' && l.item_id === t.track_id));
}
on('DELETE', '/tracks/:id', ({ user, params }) => removeTrack(myTrack(user, params.id)));
on('PUT', '/artist/tracks/:id/publish', ({ user, params, body }) => {
  const t = myTrack(user, params.id);
  if (body.published === false) t.status = 'draft';
  else {
    if (!t.file_url) fail(400, 'Ajoute un fichier audio avant de publier');
    const first = t.status !== 'published';
    t.status = 'published';
    if (first) db.follows.filter((f) => f.artist_id === t.artist_id).forEach((f) => notify(f.user_id, 'release', 'Nouveau titre', `${t.artist_name} a publié ${t.title}.`, `/track/${t.track_id}`));
  }
  return trackOut(t, true);
});
function applyAlbum(a, body, user) {
  for (const k of ['title', 'description', 'producer', 'beatmaker', 'mix_version', 'availability']) if (body[k] !== undefined) a[k] = text(body[k], k === 'description' ? 2000 : 120);
  if (body.price !== undefined) a.price = cents(body.price);
  if (body.is_free_price !== undefined) a.is_free_price = Boolean(body.is_free_price);
  if (body.min_price !== undefined) a.min_price = body.min_price === null || body.min_price === '' ? null : cents(body.min_price);
  if (body.cover_url !== undefined) a.cover_url = body.cover_url || null;
  if (a.is_free_price) a.price = 0;
  if (Array.isArray(body.track_ids)) {
    const mine = body.track_ids.filter((id) => findTrack(id)?.artist_id === user.user_id);
    db.tracks.forEach((t) => {
      if (t.album_id === a.album_id && !mine.includes(t.track_id)) t.album_id = null;
      if (mine.includes(t.track_id)) t.album_id = a.album_id;
    });
    db.albums.forEach((x) => x !== a && (x.track_ids = x.track_ids.filter((id) => !mine.includes(id))));
    a.track_ids = mine;
  }
  if (!a.title) fail(400, 'Le titre de l’album est obligatoire');
}
on('POST', '/albums', ({ user, body }) => {
  needArtist(user);
  const a = { album_id: uid('album'), artist_id: user.user_id, artist_name: user.artist_name, title: '', price: 0, is_free_price: false, min_price: null, cover_url: null, description: '', track_ids: [], status: 'draft', created_at: now() };
  applyAlbum(a, body, user);
  db.albums.push(a);
  return albumOut(a);
});
on('PUT', '/albums/:id', ({ user, params, body }) => {
  const a = myAlbum(user, params.id);
  applyAlbum(a, body, user);
  return albumOut(a);
});
function removeAlbum(a) {
  db.albums = db.albums.filter((x) => x !== a);
  db.tracks.forEach((t) => t.album_id === a.album_id && (t.album_id = null));
}
on('DELETE', '/albums/:id', ({ user, params }) => removeAlbum(myAlbum(user, params.id)));
on('PUT', '/artist/albums/:id/publish', ({ user, params, body }) => {
  const a = myAlbum(user, params.id);
  const tracks = a.track_ids.map(findTrack).filter(Boolean);
  if (body.published === false) a.status = 'draft';
  else {
    if (!tracks.some((t) => t.file_url)) fail(400, 'Un album publié contient au moins un titre avec audio');
    a.status = 'published';
    tracks.forEach((t) => t.file_url && (t.status = 'published')); // publier l'album aligne ses titres
  }
  return albumOut(a);
});
on('GET', '/artist/profile', ({ user }) => ({ ...artistOut(needArtist(user)), bio: user.bio || '', links: user.links || [], genres: user.genres || [] }));
on('PUT', '/artist/profile', async ({ user, body }) => {
  needArtist(user);
  if (body.bio !== undefined) user.bio = text(body.bio, 1200);
  if (Array.isArray(body.genres)) user.genres = body.genres.map((g) => text(g, 30)).filter(Boolean).slice(0, 6);
  if (Array.isArray(body.links)) user.links = body.links.filter((l) => /^https?:\/\//i.test(l?.url || '')).slice(0, 8).map((l) => ({ kind: text(l.kind, 20) || 'website', url: text(l.url, 300), label: text(l.label, 40) }));
  if (body.avatar instanceof Blob) user.picture = await shrink(body.avatar, 320);
  if (typeof body.avatar_url === 'string' && /^\/avatars\/mask-\d+\.jpg$/.test(body.avatar_url)) user.picture = body.avatar_url;
  if (body.artist_name !== undefined && text(body.artist_name, 60)) {
    user.artist_name = text(body.artist_name, 60);
    db.tracks.forEach((t) => t.artist_id === user.user_id && (t.artist_name = user.artist_name));
    db.albums.forEach((a) => a.artist_id === user.user_id && (a.artist_name = user.artist_name));
  }
  return { ...artistOut(user), bio: user.bio, links: user.links, genres: user.genres };
});
on('GET', '/artist/stats', ({ user }) => {
  const id = needArtist(user).user_id;
  const days = lastDays(30);
  const plays = db.plays.filter((p) => p.artist_id === id);
  const sales = db.payments.filter((p) => p.seller_id === id && p.status === 'paid');
  const adds = db.purchases.filter((p) => p.seller_id === id && !p.amount_cents);
  const playsByDay = sumBy(plays, (p) => p.day, (p) => p.count);
  const salesByDay = sumBy(sales, (p) => dayOf(p.created_at));
  const revenueByDay = sumBy(sales, (p) => dayOf(p.created_at), (p) => p.seller_net_cents);
  const mine = db.tracks.filter((t) => t.artist_id === id);
  const albums = db.albums.filter((a) => a.artist_id === id);
  const of = (rows, type, item) => rows.filter((p) => p.item_type === type && p.item_id === item);
  const net = (rows) => rows.reduce((n, p) => n + p.seller_net_cents, 0);
  const since = (n) => (p) => Date.now() - new Date(p.created_at).getTime() < n * 864e5;
  const period = (n) => ({ sales: sales.filter(since(n)).length, library_adds: adds.filter(since(n)).length, revenue_cents: net(sales.filter(since(n))) });
  const row = (x, type, key) => ({ title: x.title, cover_url: x.cover_url || null, price: x.price, is_free_price: x.is_free_price, min_price: x.min_price, status: x.status, sales: of(sales, type, key).length, library_adds: of(adds, type, key).length, likes: likes(type, key), revenue_cents: net(of(sales, type, key)), created_at: x.created_at });
  const tracks = mine.map((t) => ({ ...row(t, 'track', t.track_id), track_id: t.track_id, album_id: t.album_id, genre: t.genre, has_audio: Boolean(t.file_url), duration: t.duration || 0, plays: t.play_count || 0, listen_sec: (t.play_count || 0) * (t.preview_duration || 15) })).sort((a, b) => b.plays - a.plays);
  return {
    overview: { tracks: mine.length, published: mine.filter((t) => t.status === 'published').length, drafts: mine.filter((t) => t.status !== 'published').length, albums: albums.length, plays: tracks.reduce((n, t) => n + t.plays, 0), listen_sec: tracks.reduce((n, t) => n + t.listen_sec, 0), sales: sales.length, library_adds: adds.length, revenue_cents: net(sales), likes: tracks.reduce((n, t) => n + t.likes, 0) + albums.reduce((n, a) => n + likes('album', a.album_id), 0), followers: followers(id) },
    periods: { d7: period(7), d30: period(30) },
    series: days.map((day) => ({ day, plays: playsByDay.get(day) || 0, sales: salesByDay.get(day) || 0, revenue_cents: revenueByDay.get(day) || 0 })),
    tracks,
    albums: albums.map((a) => {
      const inside = a.track_ids.map(findTrack).filter(Boolean);
      return { ...row(a, 'album', a.album_id), album_id: a.album_id, track_count: inside.length, duration: inside.reduce((n, t) => n + (t.duration || 0), 0), plays: inside.reduce((n, t) => n + (t.play_count || 0), 0) };
    }),
  };
});
on('GET', '/artist/stripe/balance', () => null);
on('POST', '/artist/stripe/login', () => ({ url: null }));
const connectOf = (u) => ({ connect_enabled: true, details_submitted: Boolean(u.connect), charges_enabled: Boolean(u.connect), payouts_enabled: Boolean(u.connect) });
on('GET', '/artist/stripe/connect/status', ({ user }) => connectOf(needArtist(user)));
// Stripe Connect n'existe pas ici : l'activation est immédiate, et le retour suit le même chemin que le vrai.
on('POST', '/artist/stripe/connect/onboard', ({ user }) => {
  needArtist(user).connect = true;
  log('connect_onboarded', user.artist_name);
  return { url: '/artist-dashboard?connect=return' };
});
on('GET', '/artist/wallet', ({ user }) => {
  const id = needArtist(user).user_id;
  const entries = db.ledger.filter((e) => e.artist_id === id);
  return { balance_cents: balance(id), total_earned_cents: entries.filter((e) => e.kind === 'sale').reduce((n, e) => n + e.amount_cents, 0), total_paid_out_cents: -entries.filter((e) => e.kind === 'payout').reduce((n, e) => n + e.amount_cents, 0), min_payout_cents: MIN_PAYOUT, ledger: [...entries].sort(byDate).slice(0, 40), payouts: db.payouts.filter((p) => p.artist_id === id).sort(byDate) };
});
on('POST', '/artist/wallet/payout', ({ user }) => {
  const id = needArtist(user).user_id;
  if (!user.connect) fail(400, 'Active d’abord les retraits');
  const amount = balance(id);
  if (amount < MIN_PAYOUT) fail(400, `Retrait possible à partir de ${(MIN_PAYOUT / 100).toFixed(0)} €`);
  const payout = { payout_id: uid('payout'), artist_id: id, amount_cents: amount, status: 'paid', created_at: now() };
  db.payouts.push(payout);
  db.ledger.push({ entry_id: uid('wle'), artist_id: id, amount_cents: -amount, kind: 'payout', label: 'Retrait vers ton compte', created_at: now() });
  log('payout', `${user.artist_name} · ${(amount / 100).toFixed(2)}€`);
  return payout;
});

/* ---------- notifications, concours, retours ---------- */
on('GET', '/notifications', ({ user }) => {
  const items = db.notifications.filter((n) => n.user_id === need(user).user_id).sort(byDate).slice(0, 30);
  return { items, unread: items.filter((n) => !n.read).length };
});
on('POST', '/notifications/read-all', ({ user }) => db.notifications.forEach((n) => n.user_id === need(user).user_id && (n.read = true)));
on('POST', '/notifications/:id/read', ({ user, params }) => db.notifications.forEach((n) => n.user_id === need(user).user_id && n.notification_id === params.id && (n.read = true)));

const phase = (c) => (Date.now() < +new Date(c.starts_at) ? 'upcoming' : Date.now() > +new Date(c.ends_at) ? 'ended' : 'live');
function contestOut(c, limit = 50) {
  if (!c) return { contest: null, leaderboard: [], series: [], days: [] };
  const sales = db.payments.filter((p) => p.status === 'paid' && p.created_at >= c.starts_at && p.created_at <= c.ends_at);
  const totals = sumBy(sales, (p) => p.seller_id, (p) => p.seller_net_cents);
  const leaderboard = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([artist_id, revenue_cents], i) => {
    const u = db.users.find((x) => x.user_id === artist_id);
    return { rank: i + 1, artist_id, artist_name: u?.artist_name || 'Artiste', picture: u?.picture || '', genre: u?.genres?.[0] || '', revenue_cents };
  });
  const last = Math.min(Date.now(), +new Date(c.ends_at));
  const days = [];
  for (let t = +new Date(dayOf(c.starts_at)); t <= last; t += 864e5) days.push(dayOf(new Date(t).toISOString()));
  const series = leaderboard.slice(0, 3).map((row) => {
    const daily = sumBy(sales.filter((p) => p.seller_id === row.artist_id), (p) => dayOf(p.created_at), (p) => p.seller_net_cents);
    let total = 0;
    return { artist_id: row.artist_id, artist_name: row.artist_name, picture: row.picture, rank: row.rank, points: days.map((day) => ({ day, revenue_cents: (total += daily.get(day) || 0) })) };
  });
  return { contest: { ...c, phase: phase(c) }, leaderboard, series, days };
}
on('GET', '/contests/current', () => {
  const list = db.contests.filter((c) => c.is_published).sort(byDate);
  return contestOut(list.find((c) => phase(c) === 'live') || list.find((c) => phase(c) === 'upcoming') || list[0]);
});
on('GET', '/contests/:id', ({ params, query }) => {
  const c = db.contests.find((x) => x.contest_id === params.id && x.is_published) || fail(404, 'Concours introuvable');
  return contestOut(c, Math.min(200, Number(query.limit) || 50));
});
/* ---------- concours fans : la tombola ----------
   Chaque euro payé pendant le concours donne un ticket (les ajouts gratuits ne comptent pas). Une participation
   sans achat reste possible : un ticket gratuit par compte. Le tirage est pondéré par le nombre de tickets. */
const FAN_DEFAULT = () => ({
  fan_contest_id: uid('fan'),
  title: 'La tombola des fans',
  prize_label: 'PS5 + GTA VI',
  prize_detail: 'Une PlayStation 5 et le jeu GTA VI, livrés chez toi.',
  cents_per_ticket: 100,
  free_entry: true,
  starts_at: new Date(Date.now() - 6 * 864e5).toISOString(),
  ends_at: new Date(Date.now() + 15 * 864e5).toISOString(),
  is_published: true,
  winner: null,
  drawn_at: null,
  created_at: now(),
});
/** Les données d'une démo enregistrée avant le concours fans sont complétées à la volée. */
function fans() {
  if (!db.fanContests) db.fanContests = [FAN_DEFAULT()];
  if (!db.fanEntries) db.fanEntries = [];
  return db.fanContests;
}
const inWindow = (c, iso) => iso >= c.starts_at && iso <= c.ends_at;
function fanTickets(c, userId) {
  const spent = db.payments.filter((p) => p.status === 'paid' && p.buyer_id === userId && inWindow(c, p.created_at)).reduce((n, p) => n + (p.amount_cents || 0), 0);
  const free = db.fanEntries.some((e) => e.fan_contest_id === c.fan_contest_id && e.user_id === userId);
  const paid = Math.floor(spent / c.cents_per_ticket);
  return { spent_cents: spent, paid_tickets: paid, free_ticket: free, tickets: paid + (free ? 1 : 0) };
}
function fanBoard(c) {
  const ids = new Set([
    ...db.payments.filter((p) => p.status === 'paid' && inWindow(c, p.created_at)).map((p) => p.buyer_id),
    ...db.fanEntries.filter((e) => e.fan_contest_id === c.fan_contest_id).map((e) => e.user_id),
  ]);
  return [...ids].map((user_id) => ({ user_id, ...fanTickets(c, user_id) })).filter((r) => r.tickets > 0);
}
/** Prénom et initiale : on annonce le gagnant sans publier son nom complet. */
const shortName = (u) => {
  const [first = 'Un fan', last = ''] = String(u?.name || '').trim().split(/\s+/);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
};
function fanOut(c, user) {
  if (!c) return { contest: null };
  const board = fanBoard(c);
  const total = board.reduce((n, r) => n + r.tickets, 0);
  const mine = user ? fanTickets(c, user.user_id) : null;
  return {
    contest: { ...c, phase: phase(c) },
    total_tickets: total,
    participants: board.length,
    me: mine && { ...mine, chance: total ? mine.tickets / total : 0, next_ticket_cents: c.cents_per_ticket - (mine.spent_cents % c.cents_per_ticket) },
  };
}
on('GET', '/fan-contests/current', ({ user }) => {
  const list = fans().filter((c) => c.is_published).sort(byDate);
  return fanOut(list.find((c) => phase(c) === 'live') || list.find((c) => phase(c) === 'upcoming') || list[0], user);
});
on('POST', '/fan-contests/:id/free-entry', ({ user, params }) => {
  need(user);
  const c = fans().find((x) => x.fan_contest_id === params.id && x.is_published) || fail(404, 'Concours introuvable');
  if (phase(c) !== 'live') fail(400, 'Le concours n’est pas en cours');
  if (!c.free_entry) fail(400, 'Pas de participation gratuite pour ce concours');
  if (db.fanEntries.some((e) => e.fan_contest_id === c.fan_contest_id && e.user_id === user.user_id)) fail(400, 'Tu as déjà ton ticket gratuit');
  db.fanEntries.push({ entry_id: uid('fanentry'), fan_contest_id: c.fan_contest_id, user_id: user.user_id, created_at: now() });
  log('fan_entry', `${user.name || user.email} · ticket gratuit`);
  return fanOut(c, user);
});
function applyFan(c, body) {
  if (body.title !== undefined) c.title = text(body.title, 120);
  if (body.prize_label !== undefined) c.prize_label = text(body.prize_label, 120);
  if (body.prize_detail !== undefined) c.prize_detail = text(body.prize_detail, 400);
  if (body.cents_per_ticket !== undefined) c.cents_per_ticket = Math.max(50, Math.round(Number(body.cents_per_ticket) || 100));
  if (body.free_entry !== undefined) c.free_entry = Boolean(body.free_entry);
  if (body.starts_at) c.starts_at = new Date(body.starts_at).toISOString();
  if (body.ends_at) c.ends_at = new Date(body.ends_at).toISOString();
  if (body.is_published !== undefined) c.is_published = Boolean(body.is_published);
  if (!c.title) fail(400, 'Le titre est obligatoire');
  if (!c.prize_label) fail(400, 'Indique le lot à gagner');
  if (!(c.ends_at > c.starts_at)) fail(400, 'La fin doit être après le début');
}
const fanAdmin = (c) => {
  const board = fanBoard(c);
  return { ...c, phase: phase(c), participants: board.length, total_tickets: board.reduce((n, r) => n + r.tickets, 0) };
};
on('GET', '/admin/fan-contests', ({ user }) => (needAdmin(user), [...fans()].sort(byDate).map(fanAdmin)));
on('POST', '/admin/fan-contests', ({ user, body }) => {
  needAdmin(user);
  const c = { ...FAN_DEFAULT(), is_published: false };
  applyFan(c, body);
  fans().push(c);
  return fanAdmin(c);
});
on('PATCH', '/admin/fan-contests/:id', ({ user, params, body }) => {
  needAdmin(user);
  const c = fans().find((x) => x.fan_contest_id === params.id) || fail(404, 'Concours introuvable');
  applyFan(c, body);
  return fanAdmin(c);
});
on('DELETE', '/admin/fan-contests/:id', ({ user, params }) => {
  needAdmin(user);
  db.fanContests = fans().filter((c) => c.fan_contest_id !== params.id);
  db.fanEntries = db.fanEntries.filter((e) => e.fan_contest_id !== params.id);
});
/** Tirage au sort : un ticket au hasard parmi tous les tickets en jeu. */
on('POST', '/admin/fan-contests/:id/draw', ({ user, params }) => {
  needAdmin(user);
  const c = fans().find((x) => x.fan_contest_id === params.id) || fail(404, 'Concours introuvable');
  if (c.winner) fail(400, 'Le tirage a déjà eu lieu');
  const board = fanBoard(c);
  const total = board.reduce((n, r) => n + r.tickets, 0);
  if (!total) fail(400, 'Aucun ticket en jeu');
  let pick = crypto.getRandomValues(new Uint32Array(1))[0] % total;
  const row = board.find((r) => (pick -= r.tickets) < 0) || board[board.length - 1];
  const u = db.users.find((x) => x.user_id === row.user_id);
  c.winner = { user_id: row.user_id, name: shortName(u), tickets: row.tickets, total_tickets: total };
  c.drawn_at = now();
  notify(row.user_id, 'contest', 'Tu as gagné la tombola !', `Ton ticket a été tiré : ${c.prize_label} est pour toi. On te contacte pour la livraison.`, '/concours-fans');
  log('fan_draw', `${c.title} · ${c.winner.name} (${row.tickets}/${total} tickets)`);
  return fanAdmin(c);
});

on('POST', '/feedback', async ({ user, body }) => {
  if (!text(body.title)) fail(400, 'Ajoute un titre');
  if (!text(body.description, 6000)) fail(400, 'Décris ce qui se passe');
  const f = { feedback_id: uid('feedback'), title: text(body.title, 180), description: text(body.description, 6000), image: body.image instanceof Blob ? await shrink(body.image, 900) : null, user_name: user?.name || 'Anonyme', created_at: now() };
  db.feedback.push(f);
  return { submitted: true, feedback_id: f.feedback_id };
});
on('POST', '/analytics/heartbeat', () => {
  const row = db.visits.find((v) => v.day === today());
  if (row) row.count += 1;
  else db.visits.push({ day: today(), count: 1 });
});

/* ---------- admin ---------- */
on('GET', '/admin/storage', ({ user }) => (user?.is_admin ? { local: true, mongo_data_size_bytes: JSON.stringify(db).length, gridfs_files_count: db.tracks.filter((t) => String(t.file_url || '').startsWith('idb://')).length } : fail(403, 'Admin only')));
on('GET', '/admin/overview', ({ user }) => {
  needAdmin(user);
  const paid = db.payments.filter((p) => p.status === 'paid');
  const days = lastDays(30);
  const recent = paid.filter((p) => dayOf(p.created_at) >= days[0]);
  const money = (list) => ({ gross_cents: list.reduce((n, p) => n + p.amount_cents, 0), fee_cents: list.reduce((n, p) => n + p.platform_fee_cents, 0), seller_net_cents: list.reduce((n, p) => n + p.seller_net_cents, 0) });
  const gross = sumBy(recent, (p) => dayOf(p.created_at), (p) => p.amount_cents);
  const fee = sumBy(recent, (p) => dayOf(p.created_at), (p) => p.platform_fee_cents);
  return {
    counts: { users: db.users.length, artists: db.users.filter((u) => u.role === 'artist').length, tracks: db.tracks.length, albums: db.albums.length, purchases: db.purchases.length, paid: paid.length, transactions: db.payments.length },
    money: money(paid), money_30d: money(recent), currency: 'eur', fee_percent: FEE * 100,
    series: days.map((day) => ({ day, gross_cents: gross.get(day) || 0, fee_cents: fee.get(day) || 0 })),
    storage: { database_bytes: JSON.stringify(db).length, files: db.tracks.filter((t) => String(t.file_url).startsWith('idb://')).length },
  };
});
// Les comptes, écoutes, j'aime et achats sont ceux de la démo ; les sessions (durées, heures, régions, visites
// en direct) n'y sont pas suivies : elles sont reconstituées à partir du nombre de visites, pour montrer l'écran rempli.
const HOUR_SHAPE = [2, 1, 1, 0, 0, 1, 2, 4, 6, 7, 7, 8, 10, 9, 8, 8, 9, 11, 14, 16, 17, 14, 9, 5];
const REGION_SHAPE = [['France', 62], ['Belgique', 12], ['Suisse', 9], ['Canada', 8], ['Maroc', 5], ['Autres', 4]];
const LOCALE_SHAPE = [['fr-FR', 71], ['fr-BE', 10], ['fr-CH', 7], ['fr-CA', 6], ['en-US', 6]];
const PATHS = ['/browse', '/', '/track', '/artist', '/library', '/concours'];
const spread = (total, shape) => shape.map(([name, w]) => ({ name, value: Math.round((total * w) / shape.reduce((n, x) => n + x[1], 0)) })).filter((x) => x.value > 0);
const pct = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
on('GET', '/admin/analytics', ({ user, query }) => {
  needAdmin(user);
  const days = lastDays(Math.min(90, Math.max(7, Number(query.days) || 30)));
  const inRange = (iso) => dayOf(iso) >= days[0];
  const plays = db.plays.filter((p) => p.day >= days[0]);
  const paid = db.payments.filter((p) => inRange(p.created_at));
  const maps = {
    plays: sumBy(plays, (p) => p.day, (p) => p.count),
    likes: sumBy(db.likes.filter((l) => inRange(l.created_at)), (l) => dayOf(l.created_at)),
    follows: sumBy(db.follows.filter((f) => inRange(f.created_at)), (f) => dayOf(f.created_at)),
    purchases: sumBy(db.purchases.filter((p) => inRange(p.created_at)), (p) => dayOf(p.created_at)),
    revenue_cents: sumBy(paid, (p) => dayOf(p.created_at), (p) => p.amount_cents),
    signups: sumBy(db.signups.filter((s) => s.day >= days[0]), (s) => s.day),
    visitors: sumBy(db.visits.filter((v) => v.day >= days[0]), (v) => v.day, (v) => v.count),
  };
  const series = days.map((day) => ({ ...Object.fromEntries([['day', day], ...Object.entries(maps).map(([k, m]) => [k, m.get(day) || 0])]), dwell_sec: (maps.visitors.get(day) || 0) * 140 }));
  const totals = Object.fromEntries(Object.keys(series[0]).filter((k) => k !== 'day').map((k) => [k, series.reduce((n, d) => n + d[k], 0)]));
  const byTrack = sumBy(plays, (p) => p.track_id, (p) => p.count);
  const weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((label, i) => ({ label, plays: plays.filter((p) => (new Date(p.day).getUTCDay() + 6) % 7 === i).reduce((n, p) => n + p.count, 0) }));
  const ids = (rows) => new Set(rows.map((r) => r.user_id));
  const likers = ids(db.likes);
  const fans = ids(db.follows);
  const buyers = ids(db.purchases);
  const listeners = new Set([...likers, ...fans, ...buyers]);
  const both = (a, b) => [...a].filter((x) => b.has(x)).length;
  const perBuyer = sumBy(db.purchases, (p) => p.user_id);
  const repeat = [...perBuyer.values()].filter((n) => n > 1).length;
  const delays = db.purchases.map((p) => (new Date(p.created_at) - new Date(db.users.find((u) => u.user_id === p.user_id)?.created_at || p.created_at)) / 864e5).filter((d) => d >= 0);
  const sessions = totals.visitors;
  const logged = Math.round(sessions * 0.38);
  const live = 3 + (sessions % 5);
  const hourTotal = HOUR_SHAPE.reduce((a, b) => a + b, 0);
  return {
    demo: true,
    generated_at: now(),
    live: { visitors: live, logged_in: Math.round(live * 0.4), guests: live - Math.round(live * 0.4), by_path: spread(live, PATHS.slice(0, 4).map((p, i) => [p, 4 - i])), by_region: spread(live, REGION_SHAPE.slice(0, 3)) },
    engagement: { sessions, logged_in_sessions: logged, guest_sessions: sessions - logged, avg_session_sec: 140, median_session_sec: 96, total_dwell_sec: sessions * 140 },
    accounts: { users: db.users.length, artists: db.users.filter((u) => u.role === 'artist').length, admins: db.users.filter((u) => u.is_admin).length, listeners: db.users.filter((u) => u.role !== 'artist').length },
    series,
    totals,
    hours: HOUR_SHAPE.map((w, h) => ({ label: `${String(h).padStart(2, '0')}h`, visits: Math.round((sessions * w) / hourTotal), dwell_sec: Math.round((sessions * w * 140) / hourTotal) })),
    weekdays,
    regions: spread(sessions, REGION_SHAPE),
    locales: spread(sessions, LOCALE_SHAPE),
    funnel: [{ label: 'Comptes', value: db.users.length }, { label: 'Auditeurs actifs', value: listeners.size }, { label: 'Likes', value: likers.size }, { label: 'Follows', value: fans.size }, { label: 'Acheteurs', value: buyers.size }],
    retention: { unique_listeners: listeners.size, unique_likers: likers.size, unique_followers: fans.size, unique_buyers: buyers.size, guest_plays: Math.round(totals.plays * 0.35), play_to_like_pct: pct(likers.size, listeners.size), play_to_follow_pct: pct(fans.size, listeners.size), play_to_buy_pct: pct(buyers.size, listeners.size), like_to_buy_pct: pct(both(likers, buyers), likers.size), signup_to_buy_pct: pct(buyers.size, db.users.length), repeat_buyer_pct: pct(repeat, buyers.size), repeat_buyers: repeat, avg_days_to_purchase: delays.length ? Math.round((delays.reduce((a, b) => a + b, 0) / delays.length) * 10) / 10 : null },
    top_tracks: [...byTrack.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ track_id: id, title: findTrack(id)?.title || id, artist_name: findTrack(id)?.artist_name || '', plays: n })),
    recent_visitors: Array.from({ length: 12 }, (_, i) => ({ when: new Date(Date.now() - (i * 7 + 2) * 60000).toISOString(), path: PATHS[(i * 5) % PATHS.length], region: REGION_SHAPE[(i * 3) % 5][0], logged_in: i % 3 === 0, dwell_sec: 40 + ((i * 53) % 260) })),
  };
});
function applyContest(c, body) {
  for (const k of ['title', 'subtitle', 'prize_label']) if (body[k] !== undefined) c[k] = text(body[k], k === 'subtitle' ? 400 : 120);
  for (const k of ['starts_at', 'ends_at']) if (body[k]) c[k] = new Date(body[k]).toISOString();
  if (body.is_published !== undefined) c.is_published = Boolean(body.is_published);
  if (!c.title) fail(400, 'Le titre est obligatoire');
  if (c.is_published && !(c.starts_at && c.ends_at && c.ends_at > c.starts_at)) fail(400, 'Pour publier, la fin doit être après le début');
}
on('GET', '/admin/contests', ({ user }) => (needAdmin(user), [...db.contests].sort(byDate).map((c) => ({ ...c, phase: phase(c) }))));
on('POST', '/admin/contests', ({ user, body }) => {
  needAdmin(user);
  const c = { contest_id: uid('contest'), title: '', subtitle: '', starts_at: now(), ends_at: new Date(Date.now() + 14 * 864e5).toISOString(), is_published: false, prize_label: '', created_at: now() };
  applyContest(c, body);
  db.contests.push(c);
  return c;
});
on('PATCH', '/admin/contests/:id', ({ user, params, body }) => {
  needAdmin(user);
  const c = db.contests.find((x) => x.contest_id === params.id) || fail(404, 'Concours introuvable');
  applyContest(c, body);
  return c;
});
on('DELETE', '/admin/contests/:id', ({ user, params }) => {
  needAdmin(user);
  db.contests = db.contests.filter((c) => c.contest_id !== params.id);
});
const matches = (q, ...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));
on('GET', '/admin/tracks', ({ user, query }) => (needAdmin(user), db.tracks.filter((t) => matches(text(query.q).toLowerCase(), t.track_id, t.title, t.artist_name, t.status)).sort(byDate).slice(0, Number(query.limit) || 300).map((t) => trackOut(t))));
on('PATCH', '/admin/tracks/:id', ({ user, params, body }) => {
  needAdmin(user);
  const t = findTrack(params.id) || fail(404, 'Track not found');
  applyTrack(t, { title: body.title, price: body.price, is_free_price: body.is_free_price, min_price: body.min_price });
  if (['draft', 'published'].includes(body.status)) t.status = body.status;
  return trackOut(t);
});
on('DELETE', '/admin/tracks/:id', ({ user, params }) => (needAdmin(user), removeTrack(findTrack(params.id) || fail(404, 'Track not found'))));
on('GET', '/admin/albums', ({ user, query }) => (needAdmin(user), db.albums.filter((a) => matches(text(query.q).toLowerCase(), a.album_id, a.title, a.artist_name, a.status)).sort(byDate).map(albumOut)));
on('PATCH', '/admin/albums/:id', ({ user, params, body }) => {
  needAdmin(user);
  const a = findAlbum(params.id) || fail(404, 'Album not found');
  if (body.title !== undefined) a.title = text(body.title, 120) || a.title;
  if (body.price !== undefined) a.price = cents(body.price);
  if (['draft', 'published'].includes(body.status)) a.status = body.status;
  return albumOut(a);
});
on('DELETE', '/admin/albums/:id', ({ user, params }) => (needAdmin(user), removeAlbum(findAlbum(params.id) || fail(404, 'Album not found'))));
on('GET', '/admin/payment-transactions', ({ user, query }) => (needAdmin(user), [...db.payments].sort(byDate).slice(0, Number(query.limit) || 200)));
on('GET', '/admin/feedback', ({ user }) => (needAdmin(user), [...db.feedback].sort(byDate).slice(0, 300)));
on('GET', '/admin/logs', ({ user, query }) => (needAdmin(user), [...db.logs].sort(byDate).slice(0, Number(query.limit) || 200)));
