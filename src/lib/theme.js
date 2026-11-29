/**
 * Les palettes du site. Même direction artistique (tunnel d'ondes, nuage, Unbounded), autres couleurs.
 *
 * Chaque palette donne les mêmes rôles :
 *   nuit      fond de page              encre, encre2  surfaces, surfaces relevées
 *   os        texte principal, anneaux  brume          texte secondaire
 *   ambre     bord gauche des anneaux   braise         bord droit des anneaux
 *   accent    ce qui s'achète, ce qui est à toi        surAccent  texte posé sur l'accent
 *   clair     teinte des traits et bordures (en r, g, b)
 *   doux      texte courant sur les surfaces           indication textes indicatifs des champs
 *
 * Le choix se fait par l'adresse (`?theme=minuit`, à partager) ou par le sélecteur de couleurs ;
 * il est mémorisé dans le navigateur. Changer de palette recharge la page : les scènes 3D compilent
 * leurs couleurs au démarrage.
 */
export const THEMES = {
  braise: { label: 'Braise', note: 'La palette actuelle', nuit: '#0c0907', encre: '#17110c', encre2: '#241b13', os: '#f7efe2', brume: '#b4a594', ambre: '#ffb23e', braise: '#f0372b', accent: '#ff6a2b', surAccent: '#200c03', clair: [255, 232, 205], doux: '#e4d9ca', indication: '#8d8071' },
  minuit: { label: 'Minuit', note: 'Bleu nuit, cyan et violet', nuit: '#07090f', encre: '#0e1220', encre2: '#171d30', os: '#eef1fb', brume: '#9aa3bd', ambre: '#7fd1ff', braise: '#6c5bff', accent: '#4f8bff', surAccent: '#050a1a', clair: [205, 220, 255], doux: '#d6dcef', indication: '#6f7895' },
  acide: { label: 'Acide', note: 'Noir graphite, vert acide', nuit: '#090a08', encre: '#121410', encre2: '#1b1e17', os: '#f1f5e6', brume: '#a7ad98', ambre: '#d4ff3a', braise: '#19c37d', accent: '#c2f23a', surAccent: '#0c1400', clair: [220, 240, 200], doux: '#dde3cc', indication: '#7d846e' },
  velours: { label: 'Velours', note: 'Prune, rose et violet', nuit: '#0d070d', encre: '#170e18', encre2: '#241526', os: '#fbeef6', brume: '#b39fb3', ambre: '#ff9bd2', braise: '#8f3dff', accent: '#ff4fa3', surAccent: '#24000f', clair: [255, 215, 240], doux: '#ead6e4', indication: '#8a7487' },
  ocean: { label: 'Océan', note: 'Vert profond, turquoise et corail', nuit: '#06100f', encre: '#0c1a19', encre2: '#132625', os: '#eaf6f3', brume: '#93aea9', ambre: '#5ef2c9', braise: '#ff7a59', accent: '#ff7a59', surAccent: '#1f0700', clair: [200, 240, 232], doux: '#d3e6e1', indication: '#6b8783' },
  papier: { label: 'Papier', note: 'Thème clair : papier crème, encre et vermillon', light: true, nuit: '#f2ebdf', encre: '#fbf6ee', encre2: '#e9dfcf', os: '#1a130d', brume: '#6e6256', ambre: '#f08a24', braise: '#d2381f', accent: '#e2531f', surAccent: '#fff7ef', clair: [60, 40, 20], doux: '#3b3027', indication: '#9a8d7f' },
};

const KEY = 'kloud_essais_theme';
const read = () => {
  try {
    return localStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
};
const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('theme') : '';
if (fromUrl && THEMES[fromUrl]) {
  try {
    localStorage.setItem(KEY, fromUrl);
  } catch {
    // palette valable pour cette visite seulement
  }
}
export const THEME_ID = THEMES[fromUrl] ? fromUrl : THEMES[read()] ? read() : 'braise';
export const THEME = THEMES[THEME_ID];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Couleur pour les shaders : [r, g, b] entre 0 et 1. */
export const unit = (h) => hex(h).map((v) => v / 255);
/** Couleur pour le canevas 2D ou three.js : '#rrggbb'. */
export const css = (h) => h;

/** Pose la palette sur la page : variables CSS, mode clair ou sombre, couleur de la barre du navigateur. */
export function applyTheme() {
  const t = THEME;
  const root = document.documentElement;
  const vars = {
    '--nuit': t.nuit, '--encre': t.encre, '--encre-2': t.encre2, '--os': t.os, '--brume': t.brume,
    '--ambre': t.ambre, '--braise': t.braise, '--accent': t.accent, '--sur-accent': t.surAccent,
    '--texte-doux': t.doux, '--indication': t.indication,
    '--nuit-rgb': hex(t.nuit).join(', '), '--encre-rgb': hex(t.encre).join(', '), '--encre2-rgb': hex(t.encre2).join(', '),
    '--os-rgb': hex(t.os).join(', '), '--ambre-rgb': hex(t.ambre).join(', '), '--accent-rgb': hex(t.accent).join(', '),
    '--clair-rgb': t.clair.join(', '), '--trait': `rgba(${t.clair.join(', ')}, ${t.light ? 0.2 : 0.14})`,
  };
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.colorScheme = t.light ? 'light' : 'dark';
  root.dataset.theme = THEME_ID;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.nuit);
}

export function switchTheme(id) {
  if (!THEMES[id]) return;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // on passe par l'adresse
  }
  const url = new URL(window.location.href);
  url.searchParams.set('theme', id);
  window.location.assign(url.toString());
}
