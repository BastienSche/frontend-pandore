import { useState } from 'react';
import { imageUrl } from '../lib/api.js';
import { fingerprint } from '../lib/fingerprint.js';
import { coverId } from '../lib/format.js';

/**
 * Pochette d'un titre, d'un album ou d'une playlist. Son empreinte générée s'affiche en fond pendant
 * que la vraie image charge, et la remplace si elle ne charge pas.
 */
export default function Cover({ item, alt = '', style, ...props }) {
  const [tries, setTries] = useState(0); // 0 : premier essai, 1 : nouvel essai après une erreur, 2 : abandon
  const print = fingerprint(coverId(item));
  // Taille demandée au serveur : deux fois la place à l'écran (écrans denses), 512 par défaut.
  const base = imageUrl(item?.cover_url, props.width ? Number(props.width) * 2 : 512);
  const url = !item?.cover_url || tries > 1 ? print : tries ? `${base}${base.includes('?') ? '&' : '?'}r=1` : base;
  const fail = () => (tries ? setTries(2) : setTimeout(() => setTries((n) => Math.max(n, 1)), 3000));
  return <img src={url} alt={alt} loading="lazy" decoding="async" onError={fail} style={{ backgroundImage: `url(${print})`, backgroundSize: 'cover', backgroundPosition: 'center', ...style }} {...props} />;
}
