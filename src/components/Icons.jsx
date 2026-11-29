const I = ({ d, ...p }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" {...p}>
    <path d={d} />
  </svg>
);
export const PlayIcon = (p) => <I d="M3 1.5v13l11-6.5z" {...p} />;
export const PauseIcon = (p) => <I d="M3 2h3.6v12H3zM9.4 2H13v12H9.4z" {...p} />;
export const NextIcon = (p) => <I d="M2 2v12l8-6zM12 2h2v12h-2z" {...p} />;
export const PrevIcon = (p) => <I d="M14 2v12L6 8zM2 2h2v12H2z" {...p} />;
export const OutIcon = (p) => <I d="M9 2h5v5h-1.6V4.7L6.6 10.5 5.5 9.4l5.8-5.8H9zM3 4h4v1.6H4.6v5.8h5.8V9H12v4H3z" {...p} />;
export const HeartIcon = ({ filled, ...p }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" {...p}>
    <path d="M8 13.6 2.6 8.4a3.2 3.2 0 0 1 4.5-4.5l.9.9.9-.9a3.2 3.2 0 0 1 4.5 4.5z" strokeLinejoin="round" />
  </svg>
);
export const BellIcon = (p) => <I d="M8 1.5a4.5 4.5 0 0 0-4.5 4.5v2.6L2 11.5v1h12v-1l-1.5-2.9V6A4.5 4.5 0 0 0 8 1.5zM6.3 13.5a1.8 1.8 0 0 0 3.4 0z" {...p} />;
export const DownIcon = (p) => <I d="M7.2 2h1.6v7l2.6-2.6 1.1 1.1L8 12 3.5 7.5l1.1-1.1L7.2 9zM3 13h10v1.5H3z" {...p} />;
export const ListIcon = (p) => <I d="M2 3h9v1.6H2zm0 4.2h9v1.6H2zm0 4.2h6v1.6H2zM12.5 3 15 5.5 12.5 8z" {...p} />;
export const ShuffleIcon = (p) => <I d="M11 1.5 14.5 4 11 6.5V5H9.6L4.4 11.5H1.5V10h2.2l5.2-6.5H11zM1.5 4.5h2.9l1.7 2.1-.95 1.2L3.7 6H1.5zM11 9.5 14.5 12 11 14.5V13H8.9L7.2 10.9l.95-1.2L9.6 11.5H11z" {...p} />;
export const RepeatIcon = (p) => <I d="M4 3h8a2 2 0 0 1 2 2v2h-1.5V5a.5.5 0 0 0-.5-.5H4v2L1.5 3.8 4 1zM12 13H4a2 2 0 0 1-2-2V9h1.5v2a.5.5 0 0 0 .5.5h8v-2l2.5 2.7L12 15z" {...p} />;
export const VolumeIcon = (p) => <I d="M2 6h2.5L8 3v10L4.5 10H2zm8.2-1.2 1-1.1a6 6 0 0 1 0 8.6l-1-1.1a4.5 4.5 0 0 0 0-6.4z" {...p} />;
export const PlusIcon = (p) => <I d="M7.2 2h1.6v5.2H14v1.6H8.8V14H7.2V8.8H2V7.2h5.2z" {...p} />;
export const CloseIcon = (p) => <I d="m3.5 2.4 4.5 4.5 4.5-4.5 1.1 1.1L9.1 8l4.5 4.5-1.1 1.1L8 9.1l-4.5 4.5-1.1-1.1L6.9 8 2.4 3.5z" {...p} />;
export const MenuIcon = (p) => <I d="M2 3.5h12v1.6H2zm0 3.7h12v1.6H2zm0 3.7h12v1.6H2z" {...p} />;
export const ShareIcon = (p) => <I d="M8 1.5 12 5.4l-1.1 1.1-2.1-2.1V10H7.2V4.4L5.1 6.5 4 5.4zM3 9h1.6v3.4h6.8V9H13v5H3z" {...p} />;
export const TrashIcon = (p) => <I d="M6 2h4l.6 1H14v1.6H2V3h3.4zM3.4 5.8h9.2L12 14H4z" {...p} />;
export const UpIcon = (p) => <I d="M8 3.5 13 9l-1.1 1.1L8 6.1l-3.9 4L3 9z" {...p} />;
