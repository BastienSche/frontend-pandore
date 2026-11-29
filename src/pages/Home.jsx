import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { usePlayer } from '../audio/Player.jsx';
import { asList, publicArtist, useApi } from '../lib/api.js';
import { MOBILE } from '../lib/device.js';
import Safe from '../components/Safe.jsx';
import HomeLite from './HomeLite.jsx';
import { CONTEST_PAGE, useContests } from '../state/contests.jsx';

// Le tunnel (et three.js avec lui) n'est téléchargé que s'il s'affiche : jamais sur téléphone.
const Journey = lazy(() => import('../components/Journey.jsx'));

const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Home() {
  const player = usePlayer();
  // Sur téléphone, sans WebGL ou sans animation : l'accueil léger, sans tunnel.
  const [flat, setFlat] = useState(still || MOBILE);
  const stats = useApi('/public/stats');
  const tracksQ = useApi('/tracks', { limit: 200 }, (d) => asList(d, 'tracks'));
  const artistsQ = useApi('/artists', { limit: 100 }, (d) => asList(d, 'artists').map(publicArtist));
  // Le concours en cours qui concerne la personne : la tombola pour les fans, la course pour les artistes.
  const contests = useContests();
  const lead = contests.lead;
  const contest = lead && {
    to: CONTEST_PAGE[lead],
    label: lead === 'fan' ? `Concours fans : gagne ${contests.fan.contest.prize_label}` : `${contests.artist.contest.title || 'Concours artistes'} en cours`,
  };

  const playable = useMemo(() => (tracksQ.data || []).filter((t) => t.preview_url), [tracksQ.data]);
  // Dans le tunnel : un seul titre par album, pour ne pas voir sept fois la même pochette.
  const gallery = useMemo(() => {
    const seen = new Set();
    return playable.filter((t) => !seen.has(t.album_id || t.track_id) && seen.add(t.album_id || t.track_id)).slice(0, 12);
  }, [playable]);
  // Au fond du tunnel, tous les artistes qui ont au moins un titre au catalogue, les plus suivis d'abord.
  const artists = useMemo(() => {
    const withMusic = new Set((tracksQ.data || []).map((t) => t.artist_id));
    return (artistsQ.data || []).filter((a) => withMusic.has(a.user_id)).sort((a, b) => b.followers_count - a.followers_count).slice(0, flat ? 12 : 30);
  }, [flat, artistsQ.data, tracksQ.data]);

  // Au bout du tunnel, le ciel de Découvrir : une pochette par titre du catalogue.
  const catalogue = useMemo(() => (flat ? [] : (tracksQ.data || []).slice(0, 48)), [flat, tracksQ.data]);

  useEffect(() => {
    if (gallery.length) player.cue(gallery[0], gallery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallery]);

  if (!flat) {
    return (
      <main>
        <Safe onError={() => setFlat(true)}>
          <Suspense fallback={<div className="voyage" />}>
            <Journey stats={stats.data} tracks={gallery} artists={artists} catalogue={catalogue} contest={contest} onUnsupported={() => setFlat(true)} />
          </Suspense>
        </Safe>
      </main>
    );
  }

  return <HomeLite stats={stats.data} tracks={gallery} artists={artists} contest={contest} error={tracksQ.error} />;
}
