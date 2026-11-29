import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { PlayerProvider } from './audio/Player.jsx';
import Ambient from './components/Ambient.jsx';
import Dock from './components/Dock.jsx';
import Footer from './components/Footer.jsx';
import Nav from './components/Nav.jsx';
import ThemePicker from './components/ThemePicker.jsx';
import { ContestNote, CookieBanner, Protected } from './components/Shell.jsx';
import Motion from './motion/Motion.jsx';
import Admin from './pages/Admin.jsx';
import Album from './pages/Album.jsx';
import Artist from './pages/Artist.jsx';
import { AuthCallback, Forgot, Login, Register, Reset } from './pages/Auth.jsx';
import Brand from './pages/Brand.jsx';
import Browse from './pages/Browse.jsx';
import Checkout from './pages/Checkout.jsx';
import Contact from './pages/Contact.jsx';
import Contest from './pages/Contest.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Help from './pages/Help.jsx';
import Home from './pages/Home.jsx';
import Legal from './pages/Legal.jsx';
import Library from './pages/Library.jsx';
import NotFound from './pages/NotFound.jsx';
import { Playlist, Playlists } from './pages/Playlists.jsx';
import Project from './pages/Project.jsx';
import Settings from './pages/Settings.jsx';
import Track from './pages/Track.jsx';
import { AuthProvider } from './state/auth.jsx';
import { ToastProvider } from './state/toast.jsx';
import FanContest from './pages/FanContest.jsx';
import { ContestsProvider } from './state/contests.jsx';

const positions = new Map(); // hauteur de page de chaque entrée de l'historique
const jump = (top) => window.scrollTo({ top, behavior: 'instant' });

/**
 * Haut de page à chaque nouvelle route, ancre si l'URL en porte une (ex. /#manifeste),
 * et retour à la hauteur d'où l'on venait avec « précédent » et « suivant ».
 */
function Scroll() {
  const { pathname, hash, key } = useLocation();
  const type = useNavigationType();
  const state = useRef({ key: '', path: '', wanted: 0, busy: false });
  // Lu pendant le rendu : dès que la page change, le navigateur recale le défilement et écraserait la valeur gardée.
  // Un simple changement d'onglet (paramètres de l'URL) ne déplace pas la page.
  if (state.current.key !== key) {
    // L'ancienne page est encore à l'écran : on note sa hauteur avant de la quitter.
    if (state.current.key && !state.current.busy) positions.set(state.current.key, window.scrollY);
    state.current = { key, path: pathname + hash, wanted: type === 'POP' ? positions.get(key) || 0 : 0, busy: state.current.path !== pathname + hash };
  }
  useEffect(() => {
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // le navigateur garde sa restauration par défaut
    }
    const save = () => !state.current.busy && positions.set(state.current.key, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, []);
  useEffect(() => {
    const now = state.current;
    const done = () => {
      now.busy = false;
    };
    let tries = 0;
    if (hash) {
      const id = setInterval(() => {
        const el = document.getElementById(hash.slice(1));
        if (el) el.scrollIntoView({ behavior: 'smooth' });
        if (el || (tries += 1) > 20) (clearInterval(id), done());
      }, 60);
      return () => (clearInterval(id), done());
    }
    if (!now.wanted) {
      jump(0);
      done();
      return undefined;
    }
    // La page se remplit au fil des réponses du serveur : on retente jusqu'à pouvoir redescendre.
    const id = setInterval(() => {
      jump(now.wanted);
      if (Math.abs(window.scrollY - now.wanted) < 4 || (tries += 1) > 30) (clearInterval(id), done());
    }, 60);
    return () => (clearInterval(id), done());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hash]);
  return null;
}

/** L'accueil a sa propre scène ; partout ailleurs, le tunnel passe en fond. */
function Backdrop() {
  return useLocation().pathname === '/' ? null : <Ambient />;
}

const guard = (page, props) => <Protected {...props}>{page}</Protected>;

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ContestsProvider>
          <PlayerProvider>
            <Scroll />
            <Motion />
            <Backdrop />
            <Nav />
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/browse" element={<Browse />} />
              <Route path="/track/:trackId" element={<Track />} />
              <Route path="/album/:albumId" element={<Album />} />
              <Route path="/artist/:artistId" element={<Artist />} />
              <Route path="/concours" element={<Contest />} />
              {/* Anciens liens partagés (ancien front) : la page du concours en cours. */}
              <Route path="/concours/:contestId" element={<Navigate to="/concours" replace />} />
              <Route path="/concours-fans" element={<FanContest />} />

              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<Forgot />} />
              <Route path="/reset-password" element={<Reset />} />
              <Route path="/auth/callback" element={<AuthCallback />} />

              <Route path="/library" element={guard(<Library />)} />
              <Route path="/library/tracks/:trackId" element={guard(<Track />)} />
              <Route path="/library/albums/:albumId" element={guard(<Album />)} />
              <Route path="/playlists" element={guard(<Playlists />)} />
              <Route path="/playlist/:playlistId" element={guard(<Playlist />)} />
              <Route path="/paiement" element={guard(<Checkout />)} />
              <Route path="/settings" element={guard(<Settings />)} />
              <Route path="/artist-dashboard" element={guard(<Dashboard />, { artist: true })} />
              <Route path="/admin" element={guard(<Admin />, { admin: true })} />

              <Route path="/logos" element={<Brand />} />
              <Route path="/nous-decouvrir" element={<Project />} />
              <Route path="/aide" element={<Help />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/legal" element={<Legal />} />
              {['cgu', 'cgv', 'mentions-legales', 'confidentialite', 'cookies'].map((slug) => (
                <Route key={slug} path={`/${slug}`} element={<Legal slug={slug} />} />
              ))}
              <Route path="*" element={<NotFound />} />
            </Routes>
            <Footer />
            <ContestNote />
            <CookieBanner />
            <Dock />
            <ThemePicker />
          </PlayerProvider>
          </ContestsProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
