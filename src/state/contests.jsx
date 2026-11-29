/**
 * Les deux concours de Kloud, lus une fois pour tout le site :
 *   - le concours artistes (course aux revenus), page /concours ;
 *   - le concours fans (tombola : 1 € dépensé = 1 ticket), page /concours-fans.
 * Une page de concours n'est accessible que pendant son concours ; le menu, le pied de page, l'accueil et
 * l'annonce ne montrent que ce qui est en cours. Sans réponse du serveur (le vrai back n'a pas encore
 * le concours fans), le concours est simplement considéré comme fermé.
 */
import { createContext, useContext, useMemo } from 'react';
import { REAL, useApi } from '../lib/api.js';
import { useAuth } from './auth.jsx';

const Ctx = createContext(null);
// Le vrai back n'a pas encore le concours fans : on ne le lui demande que si VITE_FAN_CONTESTS=1
// (à activer quand les routes /fan-contests existeront côté serveur, voir README).
const ASK_FAN = !REAL || import.meta.env.VITE_FAN_CONTESTS === '1';

export function ContestsProvider({ children }) {
  const { user } = useAuth();
  const artistQ = useApi('/contests/current');
  const fanQ = useApi(ASK_FAN ? '/fan-contests/current' : null); // relu à chaque connexion ou achat : les tickets suivent
  const value = useMemo(() => {
    const artist = artistQ.data?.contest?.phase === 'live' ? artistQ.data : null;
    const fan = fanQ.data?.contest?.phase === 'live' ? fanQ.data : null;
    return {
      artist,
      fan,
      ready: !artistQ.loading && !fanQ.loading,
      /** Le concours à mettre en avant pour cette personne : les artistes voient le leur, les autres la tombola. */
      lead: user?.role === 'artist' ? (artist ? 'artist' : fan ? 'fan' : null) : fan ? 'fan' : artist ? 'artist' : null,
    };
  }, [artistQ.data, artistQ.loading, fanQ.data, fanQ.loading, user?.role]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useContests = () => useContext(Ctx) || { artist: null, fan: null, ready: false, lead: null };

export const CONTEST_PAGE = { artist: '/concours', fan: '/concours-fans' };
export const CONTEST_NAME = { artist: 'Concours artistes', fan: 'Concours fans' };
