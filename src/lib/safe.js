/**
 * Garde-fous de navigation.
 *
 * - safePath : un chemin de ce site uniquement (« /library », « /track/x?y »). Refuse « //autre.site »,
 *   « /\autre.site » (que les navigateurs lisent comme « //autre.site » : faille connue de react-router 6),
 *   leurs formes encodées, et les caractères de contrôle.
 * - isStripeUrl : une page de paiement ou de compte Stripe, en https.
 * - Connexion Google : le retour n'est accepté que si la connexion a été lancée depuis ce navigateur ;
 *   sans ça, un lien piégé pourrait connecter quelqu'un au compte d'un autre.
 */
export function safePath(p) {
  if (typeof p !== 'string' || !p.startsWith('/')) return '';
  if (/^\/[/\\]/.test(p) || /[\\\u0000-\u001f\u007f\s]/.test(p) || /%(5c|2f|00)/i.test(p.split('?')[0])) return '';
  return p;
}

export function isStripeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'stripe.com' || u.hostname.endsWith('.stripe.com'));
  } catch {
    return false;
  }
}

const GOOGLE = 'kloud_google_pending';
export function startGoogle() {
  try {
    sessionStorage.setItem(GOOGLE, String(Date.now()));
  } catch {
    // sans stockage, le retour sera refusé : la connexion par e-mail reste possible
  }
}
/** Vrai si une connexion Google a été lancée ici il y a moins de dix minutes ; le jeton n'est valable qu'une fois. */
export function takeGoogle() {
  try {
    const at = Number(sessionStorage.getItem(GOOGLE));
    sessionStorage.removeItem(GOOGLE);
    return at > 0 && Date.now() - at < 10 * 60 * 1000;
  } catch {
    return false;
  }
}
