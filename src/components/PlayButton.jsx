import { usePlayer } from '../audio/Player.jsx';
import { PauseIcon, PlayIcon } from './Icons.jsx';

export default function PlayButton({ track, queue, className = 'jouer', tabIndex }) {
  const player = usePlayer();
  const active = player.playing && player.track?.track_id === track.track_id;
  if (!track.preview_url && !track.file_url) return null;
  return (
    <button
      type="button"
      className={className}
      aria-pressed={active}
      aria-label={active ? `Mettre en pause ${track.title}` : `Écouter ${track.title}`}
      tabIndex={tabIndex}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        player.toggle(track, queue);
      }}
    >
      {active ? <PauseIcon /> : <PlayIcon />}
    </button>
  );
}
