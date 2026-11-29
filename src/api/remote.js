/**
 * Le vrai back de Kloud, vu depuis essais.
 *
 * Les écrans d'essais parlent un seul dialecte (celui du serveur de démo, `server.js`).
 * Ce fichier traduit : il appelle les vraies routes (`/api/...`, FastAPI) et remet leurs réponses
 * dans la forme attendue par les écrans. Rien n'est changé côté serveur.
 *
 * Trois choses ne peuvent pas passer par essais, parce que le serveur renvoie vers le site officiel :
 *   - la connexion Google (le retour OAuth est fixé sur kloud-music.fr) : le bouton est masqué ;
 *   - le lien de réinitialisation du mot de passe (envoyé par e-mail, il ouvre le site officiel) ;
 *   - le retour de Stripe si le serveur impose son adresse publique.
 */
import { ApiError } from './server.js';

// Servi en ligne plutôt que sur cette machine (même règle que HOSTED dans lib/api.js, recopiée pour éviter un import circulaire).
const HOSTED = typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
/** Images et fichiers : chemins relatifs du serveur (`/api/files/...`, `/avatars/...`). */
export const remoteUrl = (path) => (!path || /^(https?:|data:|blob:)/i.test(path) ? path || '' : `${BASE}${path.startsWith('/') ? '' : '/'}${path}`);

const NO_REFRESH = /^\/auth\/(login|register|refresh|forgot-password|reset-password)/;
const list = (data, key) => (Array.isArray(data) ? data : Array.isArray(data?.[key]) ? data[key] : Array.isArray(data?.items) ? data.items : []);
const num = (v) => Number(v) || 0;

function detail(data, status) {
  const d = data?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg).filter(Boolean).join(' · ') || `Erreur ${status}`;
  return data?.message || `Erreur ${status}`;
}

function form(fields) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => v != null && v !== '' && fd.append(k, v));
  return fd;
}

/**
 * @param {{ getToken: () => string, getRefresh: () => string, onTokens: (t: {token: string, refresh_token?: string}|null) => void }} session
 */
export function createRemote(session) {
  async function call(method, path, { query, body } = {}, retried = false) {
    const qs = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v != null && v !== '')).toString();
    const headers = { Accept: 'application/json' };
    const token = session.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body != null) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(`${BASE}/api${path}${qs ? `?${qs}` : ''}`, { method, headers, body: payload, credentials: 'omit' });
    } catch {
      throw new ApiError(0, 'Le serveur Kloud ne répond pas');
    }
    // Jeton expiré : on le renouvelle une fois, puis on rejoue la requête.
    if (res.status === 401 && token && !retried && !NO_REFRESH.test(path) && session.getRefresh()) {
      const ok = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.getRefresh() }), credentials: 'omit' })
        .then(async (r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (ok?.access_token || ok?.token) {
        session.onTokens({ token: ok.access_token || ok.token, refresh_token: ok.refresh_token });
        return call(method, path, { query, body }, true);
      }
      session.onTokens(null);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, detail(data, res.status));
    return data;
  }
  const get = (path, query) => call('GET', path, { query });
  const tracksByIds = (ids) => (ids.length ? get('/tracks', { ids: ids.join(',') }).then((d) => list(d, 'tracks')) : []);
  const upload = (kind, file) => call('POST', `/upload/${kind}`, { body: form({ file }) });
  // Les transactions et le journal ne portent que des identifiants : on retrouve les titres dans le catalogue.
  const catalogue = async () => {
    const [tracks, albums] = await Promise.all([get('/admin/tracks', { limit: 2000 }).catch(() => []), get('/admin/albums', { limit: 2000 }).catch(() => [])]);
    return new Map([...list(tracks, 'tracks').map((t) => [t.track_id, t]), ...list(albums, 'albums').map((a) => [a.album_id, a])]);
  };
  const short = (id) => (id ? String(id).replace(/^user_/, '').slice(0, 8) : '');

  /* Les routes dont la forme diffère. `m` = paramètres du chemin. Tout le reste passe tel quel. */
  const routes = [
    // --- comptes
    // En local, le retour de Google partirait vers le site officiel : bouton masqué. En ligne, le vrai état.
    ['GET', '/auth/google/status', async () => (HOSTED ? get('/auth/google/status') : { configured: false })],
    ['POST', '/auth/forgot-password', async ({ body }) => (await call('POST', '/auth/forgot-password', { body }), { sent: true })],
    // Le serveur révoque la session à partir du jeton de renouvellement.
    ['POST', '/auth/logout', async () => call('POST', '/auth/logout', { body: session.getRefresh() ? { refresh_token: session.getRefresh() } : {} })],
    ['PUT', '/auth/role', async ({ query }) => (await call('PUT', '/auth/role', { query }), get('/auth/me'))],
    ['PUT', '/users/me', async ({ body }) => {
      if (body.new_password) throw new ApiError(400, 'Pour changer de mot de passe, passe par « Mot de passe oublié »');
      const next = {};
      if (body.name !== undefined) next.name = body.name;
      if (body.picture instanceof Blob) next.picture = (await upload('cover', body.picture)).cover_url;
      else if (body.picture !== undefined) next.picture = body.picture;
      return call('PUT', '/users/me', { body: next });
    }],
    // Le serveur remplace tous les réglages d'un coup : on repart de l'existant.
    ['PUT', '/users/me/settings', async ({ body }) => call('PUT', '/users/me/settings', { body: { ...(await get('/users/me/settings')), ...body } })],

    // --- j'aime, abonnements
    ['GET', '/likes/state', async () => {
      const likes = list(await get('/likes'));
      const of = (type) => likes.filter((l) => l.item_type === type).map((l) => l.item_id);
      return { tracks: of('track'), albums: of('album'), artists: of('artist') };
    }],
    ['GET', '/likes', async () => {
      const s = await get('/likes/summary');
      return { tracks: list(s, 'tracks'), albums: list(s, 'albums'), artists: list(s, 'artists') };
    }],
    ['GET', '/follows/state', async () => ({ artists: list(await get('/follows')).map((a) => a.user_id) })],

    // --- achats
    ['GET', '/purchases/library', async () => {
      const lib = await get('/purchases/library');
      const tracks = list(lib, 'tracks');
      const albums = list(lib, 'albums');
      // Le serveur ne liste que les titres achetés à l'unité : on ajoute ceux des albums achetés.
      const have = new Set(tracks.map((t) => t.track_id));
      const extra = [...new Set(albums.flatMap((a) => a.track_ids || []))].filter((id) => id && !have.has(id));
      const fromAlbums = await Promise.resolve(tracksByIds(extra)).catch(() => []);
      return { tracks: [...tracks, ...fromAlbums.map((t) => ({ ...t, via_album: true }))], albums };
    }],
    ['GET', '/purchases/status/:id', async ({ m }) => {
      const s = await get(`/purchases/status/${m.id}`);
      return { ...s, status: s.payment_status === 'paid' ? 'paid' : s.status };
    }],

    // --- playlists
    ['GET', '/playlists/:id', async ({ m }) => {
      const p = await get(`/playlists/${m.id}`);
      const found = await tracksByIds((p.track_ids || []).filter(Boolean));
      const byId = new Map(found.map((t) => [t.track_id, t]));
      return { ...p, tracks: (p.track_ids || []).map((id) => byId.get(id)).filter(Boolean) };
    }],
    ['PUT', '/playlists/:id/tracks', async ({ m, body }) => call('PUT', `/playlists/${m.id}/tracks`, { body: body.track_ids || [] })],

    // --- espace artiste
    ['GET', '/artist/albums', async () => {
      const me = await get('/auth/me');
      const [drafts, mine] = await Promise.all([get('/albums', { status: 'draft', limit: 200 }).catch(() => []), get(`/artists/${me.user_id}`).catch(() => ({}))]);
      const all = [...list(drafts, 'albums'), ...list(mine.albums)];
      return [...new Map(all.map((a) => [a.album_id, { track_ids: [], ...a }])).values()];
    }],
    ['POST', '/upload/audio', async ({ body }) => upload('audio', body.file)],
    ['POST', '/upload/cover', async ({ body }) => upload('cover', body.file)],
    // Le serveur crée le titre, puis on lui attache son audio et sa pochette.
    ['POST', '/tracks', async ({ body }) => {
      const { file_url, preview_url, cover_url, ...fields } = body;
      const created = await call('POST', '/tracks', { body: { genre: '', price: 0, ...fields, status: 'draft' } });
      const media = Object.fromEntries(Object.entries({ file_url, preview_url, cover_url }).filter(([, v]) => v));
      return Object.keys(media).length ? call('PUT', `/tracks/${created.track_id}`, { body: media }) : created;
    }],
    ['PUT', '/artist/tracks/:id/publish', async ({ m }) => call('PUT', `/artist/tracks/${m.id}/publish`)],
    ['PUT', '/artist/albums/:id/publish', async ({ m }) => call('PUT', `/artist/albums/${m.id}/publish`)],
    ['POST', '/albums', async ({ body }) => {
      const { track_ids, cover_url, ...fields } = body;
      const created = await call('POST', '/albums', { body: { price: 0, ...fields, status: 'draft' } });
      const more = { ...(track_ids?.length ? { track_ids } : {}), ...(cover_url ? { cover_url } : {}) };
      return Object.keys(more).length ? call('PUT', `/albums/${created.album_id}`, { body: more }) : created;
    }],
    ['GET', '/artist/profile', async () => {
      const me = await get('/auth/me');
      const p = await get('/artist/profile').catch((e) => (e.status === 404 ? {} : Promise.reject(e)));
      return { user_id: me.user_id, artist_name: p.name || me.artist_name, picture: me.picture || '', avatar_url: p.avatar_url || '', bio: p.bio || '', links: p.links || [], genres: p.genres || [] };
    }],
    ['PUT', '/artist/profile', async ({ body }) => {
      const me = await get('/auth/me');
      const next = { name: String(body.artist_name || '').trim() || me.artist_name || me.name, bio: body.bio, links: body.links, genres: body.genres };
      if (body.avatar instanceof Blob) next.avatar_url = (await upload('cover', body.avatar)).cover_url;
      else if (typeof body.avatar_url === 'string') next.avatar_url = body.avatar_url; // un masque fourni par le serveur
      const p = await call('PUT', '/artist/profile', { body: next });
      return { user_id: me.user_id, artist_name: p.name, picture: me.picture || '', avatar_url: p.avatar_url || '', bio: p.bio || '', links: p.links || [], genres: p.genres || [] };
    }],
    // Statistiques : même forme que la démo. Le serveur ne donne pas de série jour par jour, seulement 7 et 30 jours.
    ['GET', '/artist/stats', async () => {
      const [s, me] = await Promise.all([get('/artist/stats'), get('/auth/me')]);
      const profile = await get(`/artists/${me.user_id}`).catch(() => ({}));
      const o = s.overview || {};
      const period = (p = {}) => ({ sales: num(p.sales), library_adds: num(p.library_adds), revenue_cents: num(p.revenue) });
      const row = (x) => ({ title: x.title, cover_url: x.cover_url || null, price: num(x.price), is_free_price: Boolean(x.is_free_price), min_price: x.min_price ?? null, status: x.status || 'draft', duration: num(x.duration_sec ?? x.duration), plays: num(x.play_count), sales: num(x.sales_count), library_adds: num(x.library_adds_count), likes: num(x.likes_count), revenue_cents: num(x.revenue), created_at: x.created_at || null });
      return {
        overview: { tracks: num(o.total_tracks), published: num(o.published_tracks), drafts: num(o.draft_tracks), albums: list(s.album_stats).length, plays: num(o.total_play_count), listen_sec: num(o.total_play_duration_sec), sales: num(o.total_sales), library_adds: num(o.total_library_adds), revenue_cents: num(o.total_revenue), likes: num(o.total_likes_tracks) + num(o.total_likes_albums), followers: num(profile.followers_count) },
        periods: { d7: period(s.period_stats?.last_7_days), d30: period(s.period_stats?.last_30_days) },
        series: [],
        tracks: list(s.track_stats).map((t) => ({ ...row(t), track_id: t.track_id, album_id: t.album_id || null, genre: t.genre || '', has_audio: Boolean(t.file_url || t.preview_url), listen_sec: num(t.play_duration_sec) })),
        albums: list(s.album_stats).map((a) => ({ ...row(a), album_id: a.album_id, track_count: num(a.track_count) })),
      };
    }],
    ['GET', '/artist/stripe/balance', async () => {
      const b = await get('/artist/stripe/connect/balance').catch(() => null);
      return b ? { available_cents: num(b.available_cents), pending_cents: num(b.pending_cents) } : null;
    }],
    ['POST', '/artist/stripe/login', async () => call('POST', '/artist/stripe/connect/login-link')],
    ['GET', '/artist/wallet', async () => {
      const w = await get('/artist/wallet');
      return { ...w, balance_cents: num(w.available_cents), total_earned_cents: num(w.available_cents) + num(w.paid_out_cents), total_paid_out_cents: num(w.paid_out_cents), min_payout_cents: num(w.min_payout_cents) || 1000, ledger: null, payouts: [] };
    }],

    // --- notifications, retours, audience
    ['GET', '/notifications', async () => {
      const n = await get('/notifications');
      return { items: list(n).map((x) => ({ ...x, link: x.href || x.link || '/' })), unread: num(n.unread_count) };
    }],
    ['POST', '/feedback', async ({ body }) => call('POST', '/feedback', { body: form({ title: body.title, description: body.description, image: body.image }) })],
    ['POST', '/analytics/heartbeat', async () => {
      let sid = '';
      try {
        sid = sessionStorage.getItem('kloud_analytics_sid_v') || `essais_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        sessionStorage.setItem('kloud_analytics_sid_v', sid);
      } catch {
        sid = `essais_${Date.now().toString(36)}_x`;
      }
      return call('POST', '/analytics/heartbeat', { body: { session_id: sid, path: window.location.pathname, locale: navigator.language, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } });
    }],

    // --- admin
    ['GET', '/admin/overview', async () => {
      const o = await get('/admin/overview');
      const c = o.counts || {};
      const m = o.money || {};
      return {
        counts: { ...c, paid: num(c.paid_transactions), transactions: num(c.payment_transactions) },
        money: { gross_cents: num(m.gross_cents), fee_cents: num(m.platform_fees_cents), seller_net_cents: num(m.seller_net_cents) },
        money_30d: { gross_cents: num(m.gross_cents_30d), fee_cents: num(m.platform_fees_cents_30d), seller_net_cents: num(m.seller_net_cents_30d) },
        fee_percent: num(m.platform_fee_percent) || 5,
        series: list(o.series_30d),
      };
    }],
    // Fréquentation : tout ce que le serveur mesure. Les identifiants de compte des visiteurs ne sont pas repris.
    ['GET', '/admin/analytics', async ({ query }) => {
      const a = await get('/admin/analytics', query);
      const pairs = (rows) => list(rows).map((r) => ({ name: String(r.name ?? '—'), value: num(r.value) }));
      const series = list(a.daily).map((d) => ({ day: d.day, plays: num(d.plays), likes: num(d.likes), follows: num(d.follows), purchases: num(d.purchases), revenue_cents: num(d.revenue_cents ?? d.revenue), signups: num(d.signups), visitors: num(d.visitors ?? d.sessions ?? d.visits), dwell_sec: num(d.dwell_sec) }));
      const keys = ['plays', 'likes', 'follows', 'purchases', 'revenue_cents', 'signups', 'visitors', 'dwell_sec'];
      const sums = Object.fromEntries(keys.map((k) => [k, series.reduce((n, d) => n + d[k], 0)]));
      const t = a.totals || {};
      const e = a.engagement || {};
      const r = a.retention || {};
      return {
        generated_at: a.generated_at || null,
        live: { visitors: num(a.live?.visitors), logged_in: num(a.live?.logged_in), guests: num(a.live?.guests), by_path: pairs(a.live?.by_path), by_region: pairs(a.live?.by_region) },
        engagement: { sessions: num(e.sessions), logged_in_sessions: num(e.logged_in_sessions), guest_sessions: num(e.guest_sessions), avg_session_sec: num(e.avg_session_sec), median_session_sec: num(e.median_session_sec), total_dwell_sec: num(e.total_dwell_sec) },
        accounts: { users: num(a.accounts?.users), artists: num(a.accounts?.artists), admins: num(a.accounts?.admins), listeners: num(a.accounts?.listeners) },
        series,
        totals: { ...sums, plays: num(t.plays ?? sums.plays), likes: num(t.likes ?? sums.likes), follows: num(t.follows ?? sums.follows), purchases: num(t.purchases ?? sums.purchases), revenue_cents: num(t.revenue_cents ?? sums.revenue_cents), signups: num(t.signups ?? sums.signups) },
        hours: list(a.hours).map((h) => ({ label: h.label || `${String(h.hour).padStart(2, '0')}h`, visits: num(h.visits), dwell_sec: num(h.dwell_sec) })),
        weekdays: list(a.weekdays).map((w) => ({ label: w.label, plays: num(w.plays) })),
        regions: pairs(a.regions),
        locales: pairs(a.locales),
        funnel: list(a.funnel).map((f) => ({ label: f.step, value: num(f.n) })),
        retention: { unique_listeners: num(r.unique_listeners), unique_likers: num(r.unique_likers), unique_followers: num(r.unique_followers), unique_buyers: num(r.unique_buyers), guest_plays: num(r.guest_plays), play_to_like_pct: num(r.play_to_like_pct), play_to_follow_pct: num(r.play_to_follow_pct), play_to_buy_pct: num(r.play_to_buy_pct), like_to_buy_pct: num(r.like_to_buy_pct), signup_to_buy_pct: num(r.signup_to_buy_pct), repeat_buyer_pct: num(r.repeat_buyer_pct), repeat_buyers: num(r.repeat_buyers), avg_days_to_purchase: r.avg_days_to_purchase ?? null },
        top_tracks: list(a.top_tracks).map((x) => ({ track_id: x.track_id, title: x.title || x.name || x.track_id, artist_name: x.artist_name || '', plays: num(x.plays ?? x.play_count ?? x.value) })),
        recent_visitors: list(a.recent_visitors).map((v) => ({ when: v.when, path: v.path || '/', region: v.region || '—', logged_in: Boolean(v.logged_in), dwell_sec: num(v.dwell_sec) })),
      };
    }],
    ['GET', '/admin/tracks', async ({ query }) => list(await get('/admin/tracks', query), 'tracks')],
    ['GET', '/admin/albums', async ({ query }) => list(await get('/admin/albums', query), 'albums')],
    ['GET', '/admin/contests', async () => list(await get('/admin/contests'), 'contests').map((c) => ({ phase: Date.now() < +new Date(c.starts_at) ? 'upcoming' : Date.now() > +new Date(c.ends_at) ? 'ended' : 'live', ...c }))],
    ['GET', '/admin/payment-transactions', async ({ query }) => {
      const [rows, items] = await Promise.all([get('/admin/payment-transactions', query), catalogue()]);
      return list(rows).map((p) => {
        const meta = p.metadata || {};
        const item = items.get(meta.item_id) || {};
        return { txn_id: p.transaction_id || p.session_id, created_at: p.created_at, buyer_name: meta.buyer_name || `Compte ${short(p.user_id)}`, item_title: item.title || meta.item_title || [meta.item_type, meta.item_id].filter(Boolean).join(' ') || p.session_id, seller_name: item.artist_name || meta.artist_name || short(p.artist_id), amount_cents: num(p.amount), platform_fee_cents: num(p.platform_fee_cents), seller_net_cents: num(p.seller_amount_cents), status: p.payment_status || p.status };
      });
    }],
    ['GET', '/admin/feedback', async () => list(await get('/admin/feedback')).map((f) => ({ feedback_id: f.feedback_id, title: f.title, description: f.description, image: f.image_url ? remoteUrl(f.image_url) : null, user_name: f.reporter_name || f.reporter_email || 'Anonyme', created_at: f.created_at }))],
    ['GET', '/admin/logs', async ({ query }) => {
      const [rows, items] = await Promise.all([get('/admin/logs', query), catalogue()]);
      return list(rows).map((l) => {
        const d = l.data || {};
        const item = items.get(d.item_id);
        const parts = [item ? `${item.title} · ${item.artist_name}` : [d.item_type, d.item_id].filter(Boolean).join(' '), d.amount_cents != null ? `${(num(d.amount_cents) / 100).toFixed(2)}€` : '', d.user_id ? `compte ${short(d.user_id)}` : ''];
        return { log_id: l.event_id, type: l.kind, created_at: l.created_at, detail: parts.filter(Boolean).join(' · ') || Object.entries(d).filter(([, v]) => v != null && typeof v !== 'object').slice(0, 4).map(([k, v]) => `${k} : ${v}`).join(' · ') };
      });
    }],
  ].map(([method, pattern, fn]) => {
    const keys = [];
    return { method, fn, keys, re: new RegExp(`^${pattern.replace(/:[a-z_]+/g, (k) => (keys.push(k.slice(1)), '([^/]+)'))}$`) };
  });

  return async function handle(method, path, { query = {}, body = null } = {}) {
    for (const r of routes) {
      const hit = r.method === method && path.match(r.re);
      if (hit) return r.fn({ query, body: body || {}, m: Object.fromEntries(r.keys.map((k, i) => [k, hit[i + 1]])) });
    }
    return call(method, path, { query, body });
  };
}
