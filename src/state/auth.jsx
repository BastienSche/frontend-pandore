import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, useApi } from '../lib/api.js';
import { safePath as internal } from '../lib/safe.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const POST_LOGIN = 'kloud_post_login';
/** Chemin interne uniquement (voir lib/safe.js), jamais une page d'authentification. */
const safePath = (p) => (internal(p) && !/^\/(login|register|auth|forgot-password|reset-password)/.test(p) ? p : '');
export function rememberPath(path) {
  try {
    if (safePath(path)) sessionStorage.setItem(POST_LOGIN, path);
  } catch {
    // sans stockage, on reviendra au catalogue
  }
}
export function takePath(fallback = '/browse') {
  try {
    const p = safePath(sessionStorage.getItem(POST_LOGIN));
    sessionStorage.removeItem(POST_LOGIN);
    return p || fallback;
  } catch {
    return fallback;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  const refresh = useCallback(async () => {
    if (!getToken()) return setUser(null);
    try {
      setUser(await api.get('/auth/me'));
    } catch {
      setToken('');
      setUser(null);
    }
    return undefined;
  }, []);
  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, [refresh]);

  const adopt = useCallback((session) => {
    setToken(session.token || session.access_token, session.refresh_token || '');
    setUser(session.user || null);
  }, []);
  const login = useCallback(async (email, password) => adopt(await api.post('/auth/login', { email, password })), [adopt]);
  // L'inscription ne renvoie pas de session : on enchaîne une connexion, comme sur le vrai service.
  const register = useCallback(async (form) => {
    await api.post('/auth/register', form);
    await login(form.email, form.password);
  }, [login]);
  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    setToken('');
    setUser(null);
  }, []);
  // Retour de Google : le jeton court et celui qui le renouvelle (sinon la session tomberait au bout d'un quart d'heure,
  // ou garderait le jeton de renouvellement d'un ancien compte).
  const withToken = useCallback(async (token, refreshToken) => {
    setToken(token, refreshToken || '');
    await refresh();
  }, [refresh]);

  // Ce que l'utilisateur possède, ses j'aime, ses abonnements : lus une fois, partagés par tous les écrans.
  const libraryQ = useApi(user ? '/purchases/library' : null);
  const likesQ = useApi(user ? '/likes/state' : null);
  const followsQ = useApi(user ? '/follows/state' : null);
  const settingsQ = useApi(user ? '/users/me/settings' : null);

  const value = useMemo(() => {
    const lib = libraryQ.data || { tracks: [], albums: [] };
    const ownedTracks = new Map(lib.tracks.map((t) => [t.track_id, t]));
    const ownedAlbums = new Set(lib.albums.map((a) => a.album_id));
    return {
      user, ready, login, register, logout, refresh, withToken, setUser,
      library: lib,
      ownedTrack: (id) => ownedTracks.get(id) || null,
      ownsAlbum: (id) => ownedAlbums.has(id),
      likes: { track: new Set(likesQ.data?.tracks || []), album: new Set(likesQ.data?.albums || []), artist: new Set(likesQ.data?.artists || []) },
      following: new Set(followsQ.data?.artists || []),
      settings: settingsQ.data || null,
    };
  }, [user, ready, login, register, logout, refresh, withToken, libraryQ.data, likesQ.data, followsQ.data, settingsQ.data]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
