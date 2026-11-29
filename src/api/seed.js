/**
 * Données de démonstration. Tout est inventé : artistes, titres, ventes, concours.
 * Les dates sont calculées par rapport à aujourd'hui pour que le concours soit en cours
 * et que les statistiques des 30 derniers jours aient du contenu.
 */
export const DEMO_PASSWORD = 'kloud-demo';
export const DEMO_ACCOUNTS = [
  { email: 'auditeur@kloud.test', label: 'Auditeur', note: 'Camille, quelques achats déjà faits' },
  { email: 'artiste@kloud.test', label: 'Artiste', note: 'Lune Basse, avec ventes et cagnotte' },
  { email: 'admin@kloud.test', label: 'Admin', note: 'Accès au back-office' },
];

/** Mot de passe brouillé, pas chiffré : suffisant pour une démo locale, jamais pour un vrai service. */
export function scramble(password) {
  let h = 2166136261;
  for (const c of `kloud:${password}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16);
}

function rng(seedValue) {
  let g = seedValue;
  return () => {
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// [nom d'artiste, genre, bio, [titres], album éventuel]
const CATALOGUE = [
  ['Lune Basse', 'Électro', 'Nappes lentes et basses rondes, enregistrées la nuit entre Marseille et Aubagne.', ['Minuit Saint-Denis', 'Basse saison', 'Marée de plomb', 'Les lampadaires', 'Dernier métro'], 'Basse saison'],
  ['Odile Varenne', 'Chanson', 'Des chansons courtes, un piano droit et beaucoup de silences.', ['Papier calque', 'La cour des miracles', 'Tu reviendras lundi'], null],
  ['Les Heures Creuses', 'Ambient', 'Duo. Field recordings, orgue et magnétophones fatigués.', ['Grand large', 'Salle d’attente', 'Phare éteint', 'Brume de onze heures'], 'Grand large'],
  ['KAÏROS 93', 'Rap', 'Rap de quartier nord, textes serrés, prods maison.', ['Béton tendre', 'Zéro détour', 'Ligne 32', 'Frères d’armes'], 'Béton tendre'],
  ['Mira Solal', 'Pop', 'Pop solaire et refrains qui collent, écrite sur un clavier d’occasion.', ['Sel & néon', 'Juillet sans toi', 'Piscine municipale', 'Carte postale'], 'Sel & néon'],
  ['Tomé', 'House', 'House chaude pour fins de soirée et débuts de matinée.', ['Rue des Martyrs, 6 h', 'Chaleur tournante', 'Cinq à sept'], null],
  ['Anouk Féral', 'R&B', 'Voix basse, tempos lents, histoires vraies.', ['Vertige doux', 'Appelle-moi demain', 'Soie'], null],
  ['Maison Brume', 'Indé', 'Quatre amis, un garage, trop de pédales d’effet.', ['Faubourg', 'Les grands ensembles', 'Novembre'], null],
  ['Sélim Ortega', 'Jazz', 'Contrebassiste. Trio acoustique enregistré en une prise.', ['Trois quarts de lune', 'Le Panier', 'Blue canebière'], null],
  ['Nuit Blanche Club', 'Techno', 'Collectif. Machines seulement, pas d’ordinateur.', ['Hangar 14', 'Acier trempé', 'Sortie de secours'], null],
];
const LISTENERS = ['Camille', 'Inès', 'Malo', 'Sacha', 'Yanis', 'Louise', 'Noé', 'Zoé', 'Adam', 'Léa'];
// [bpm, note de base] par genre, pour l'audio généré
export const GENRE_SOUND = {
  Électro: [104, 57], Chanson: [78, 60], Ambient: [66, 52], Rap: [88, 50], Pop: [112, 59], House: [122, 54], 'R&B': [84, 56], Indé: [100, 53], Jazz: [92, 58], Techno: [130, 49],
};

export function seed() {
  const r = rng(20261120);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const ago = (days, hours = 0) => new Date(Date.now() - days * 864e5 - hours * 36e5).toISOString();
  const day = (iso) => iso.slice(0, 10);
  const hex = (n = 12) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('');
  const password = scramble(DEMO_PASSWORD);

  const db = {
    users: [], sessions: [], settings: {}, tracks: [], albums: [], playlists: [], likes: [], follows: [], purchases: [], checkouts: [],
    payments: [], ledger: [], payouts: [], notifications: [], plays: [], contests: [], feedback: [], logs: [], resets: [], signups: [], visits: [],
  };
  const log = (type, detail, at) => db.logs.push({ log_id: `txe_${hex()}`, type, detail, created_at: at });

  // --- comptes
  const user = (i, name, email, extra = {}) => {
    const u = { user_id: `user_${hex()}`, email, name, picture: '', role: 'user', artist_name: null, is_admin: false, password, created_at: ago(120 - i * 3), ...extra };
    db.users.push(u);
    db.signups.push({ day: day(u.created_at) });
    return u;
  };
  const artists = CATALOGUE.map(([artistName, genre, bio], i) =>
    user(i, artistName, i === 0 ? 'artiste@kloud.test' : `artiste${i}@kloud.test`, { role: 'artist', artist_name: artistName, bio, genres: [genre], links: [{ kind: 'instagram', url: 'https://instagram.com/', label: '' }], connect: i < 6 }),
  );
  const listeners = LISTENERS.map((name, i) => user(10 + i, name, i === 0 ? 'auditeur@kloud.test' : `auditeur${i}@kloud.test`));
  user(30, 'Admin Kloud', 'admin@kloud.test', { is_admin: true });

  // --- catalogue
  CATALOGUE.forEach(([artistName, genre, , titles, albumTitle], a) => {
    const artist = artists[a];
    const [bpm, root] = GENRE_SOUND[genre];
    const album = albumTitle
      ? { album_id: `album_${hex()}`, title: albumTitle, artist_id: artist.user_id, artist_name: artistName, price: 600 + a * 100, is_free_price: false, min_price: null, cover_url: null, description: `${titles.length - 1} titres. ${CATALOGUE[a][2]}`, track_ids: [], status: 'published', created_at: ago(40 - a * 3) }
      : null;
    if (album) db.albums.push(album);
    titles.forEach((title, i) => {
      // Un mélange des quatre cas de prix : gratuit, fixe, libre, libre avec minimum.
      const kind = (a + i) % 5;
      const price = kind === 0 ? 0 : [99, 120, 150, 200][(a + i) % 4];
      const libre = kind === 1 || kind === 3;
      const track = {
        track_id: `track_${hex()}`, title, artist_id: artist.user_id, artist_name: artistName, album_id: album && i < titles.length - 1 ? album.album_id : null,
        price: libre ? 0 : price, is_free_price: libre, min_price: kind === 3 ? 200 : null, duration: 40 + Math.floor(r() * 16), preview_url: 'synth://', preview_start_time: 8, preview_duration: 15, file_url: 'synth://',
        cover_url: null, genre, description: '', bpm: bpm + Math.floor(r() * 8) - 4, key: null, root: root + Math.floor(r() * 5) - 2, mix_version: pick(['mixed', 'mastered']), producer: artistName, beatmaker: null, mastering: null, splits: [{ party: artistName, percent: 100, role: 'Interprète' }],
        status: 'published', play_count: 0, created_at: ago(38 - a * 3 - i, i * 2),
      };
      track.preview_url = track.file_url = `synth://${track.track_id}`;
      if (track.album_id) album.track_ids.push(track.track_id);
      db.tracks.push(track);
    });
  });
  // Un brouillon, pour que l'espace artiste de démo en montre un.
  const draft = { ...db.tracks[0], track_id: `track_${hex()}`, title: 'Sans titre (maquette)', album_id: null, status: 'draft', play_count: 0, created_at: ago(1) };
  draft.preview_url = draft.file_url = `synth://${draft.track_id}`;
  db.tracks.push(draft);

  const published = db.tracks.filter((t) => t.status === 'published');
  const popularity = new Map(published.map((t, i) => [t.track_id, 0.3 + r() * (i % 4 === 0 ? 2.2 : 1)]));

  // --- écoutes des 30 derniers jours (agrégées par jour et par titre)
  for (let d = 29; d >= 0; d -= 1) {
    for (const t of published) {
      const n = Math.floor(popularity.get(t.track_id) * (1 + r() * 4) * (d < 12 ? 1.4 : 1));
      if (n > 0) db.plays.push({ track_id: t.track_id, artist_id: t.artist_id, day: day(ago(d)), count: n });
      t.play_count += n;
    }
    db.visits.push({ day: day(ago(d)), count: 20 + Math.floor(r() * 40) });
  }

  // --- ventes
  const sale = (buyer, item, type, amount, at) => {
    const fee = Math.round(amount * 0.05);
    const purchase = { purchase_id: `purchase_${hex()}`, user_id: buyer.user_id, item_type: type, item_id: type === 'track' ? item.track_id : item.album_id, seller_id: item.artist_id, amount_cents: amount, platform_fee_cents: fee, seller_net_cents: amount - fee, session_id: amount ? `cs_test_${hex(16)}` : null, created_at: at };
    db.purchases.push(purchase);
    if (!amount) return log('library_add', `${buyer.name} · ${item.title}`, at);
    db.payments.push({ txn_id: `txn_${hex()}`, session_id: purchase.session_id, status: 'paid', amount_cents: amount, platform_fee_cents: fee, seller_net_cents: amount - fee, buyer_id: buyer.user_id, buyer_name: buyer.name, seller_id: item.artist_id, seller_name: item.artist_name, item_type: type, item_id: purchase.item_id, item_title: item.title, created_at: at });
    db.ledger.push({ entry_id: `wle_${hex()}`, artist_id: item.artist_id, amount_cents: amount - fee, kind: 'sale', label: item.title, created_at: at });
    log('checkout_paid', `${buyer.name} · ${item.title} · ${(amount / 100).toFixed(2)}€`, at);
    return undefined;
  };
  const owns = new Set();
  for (let n = 0; n < 150; n += 1) {
    const buyer = pick(listeners);
    const album = r() < 0.12 ? pick(db.albums) : null;
    const item = album || published[Math.floor(Math.pow(r(), 1.6) * published.length)];
    const key = `${buyer.user_id}:${album ? album.album_id : item.track_id}`;
    if (owns.has(key)) continue;
    owns.add(key);
    const amount = album ? album.price : item.is_free_price ? Math.max(item.min_price || 0, pick([0, 100, 200, 300, 500])) : item.price;
    sale(buyer, item, album ? 'album' : 'track', amount, ago(Math.floor(r() * 26), Math.floor(r() * 20)));
  }
  db.purchases.sort((a, b) => a.created_at.localeCompare(b.created_at));
  db.payments.sort((a, b) => a.created_at.localeCompare(b.created_at));
  db.ledger.sort((a, b) => a.created_at.localeCompare(b.created_at));

  // --- j'aime, abonnements, playlists
  listeners.forEach((u, i) => {
    published.filter(() => r() < 0.18).forEach((t) => db.likes.push({ user_id: u.user_id, item_type: 'track', item_id: t.track_id, created_at: ago(Math.floor(r() * 20)) }));
    artists.filter((_, a) => (a + i) % 3 === 0 || r() < 0.2).forEach((a) => db.follows.push({ user_id: u.user_id, artist_id: a.user_id, created_at: ago(Math.floor(r() * 25)) }));
  });
  db.playlists.push({ playlist_id: `playlist_${hex()}`, user_id: listeners[0].user_id, name: 'Dimanche matin', description: 'Lent, doux, pas pressé.', track_ids: published.filter((t) => ['Ambient', 'Chanson', 'Jazz'].includes(t.genre)).slice(0, 5).map((t) => t.track_id), created_at: ago(9) });

  // --- concours en cours, notifications, retours
  db.contests.push({ contest_id: `contest_${hex()}`, title: 'Course aux revenus', subtitle: 'Le classement suit ce que les artistes ont réellement gagné sur leurs ventes payantes. Les ajouts gratuits ne comptent pas.', starts_at: ago(13), ends_at: ago(-8), is_published: true, prize_label: '2 jours de studio', created_at: ago(15) });
  db.notifications.push(
    { notification_id: `notif_${hex()}`, user_id: artists[0].user_id, type: 'sale', title: 'Nouvelle vente', body: 'Minuit Saint-Denis vient d’être acheté.', link: '/artist-dashboard', read: false, created_at: ago(0, 3) },
    { notification_id: `notif_${hex()}`, user_id: artists[0].user_id, type: 'follow', title: 'Nouvel abonné', body: 'Inès te suit.', link: '/artist-dashboard', read: false, created_at: ago(1) },
    { notification_id: `notif_${hex()}`, user_id: listeners[0].user_id, type: 'release', title: 'Nouveau titre', body: 'Lune Basse a publié Dernier métro.', link: `/track/${db.tracks[4].track_id}`, read: false, created_at: ago(2) },
  );
  db.feedback.push({ feedback_id: `feedback_${hex()}`, title: 'Le lecteur est top', description: 'J’aimerais pouvoir réordonner la file d’attente.', image: null, user_name: 'Inès', created_at: ago(4) });
  return db;
}
