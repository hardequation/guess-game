// Иконки — SVG, без эмодзи в интерфейсе (ТЗ §15).
type P = { size?: number; color?: string };

export const NoteIcon = ({ size = 24, color = '#fff' }: P) => (
  <svg width={size} height={size} viewBox="0 0 22 24" aria-hidden><path d="M8 18V3l12-2v15" fill="none" stroke={color} strokeWidth="2.4" /><circle cx="5" cy="18" r="3.5" fill={color} /><circle cx="17" cy="16" r="3.5" fill={color} /></svg>
);
export const BoltIcon = ({ size = 24, color = '#fff' }: P) => (
  <svg width={size * 0.85} height={size} viewBox="0 0 22 26" aria-hidden><path d="M13 1 2 15h8l-2 10 12-15h-8z" fill={color} /></svg>
);
export const StarIcon = ({ size = 24, color = '#FFD23F' }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6 5.6 21.1 7 14l-5.3-5 7.2-.9z" fill={color} /></svg>
);
export const FilmIcon = ({ size = 24, color = '#fff' }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke={color} strokeWidth="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" stroke={color} strokeWidth="2" /></svg>
);
export const BallIcon = ({ size = 24, color = '#fff' }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9.5" fill="none" stroke={color} strokeWidth="2" /><path d="M12 7l4 3-1.5 4.5h-5L8 10z" fill={color} /><path d="M12 2.5V7M16 10l5-1.5M14.5 14.5l2.5 4.5M9.5 14.5 7 19M8 10 3 8.5" stroke={color} strokeWidth="1.6" /></svg>
);
export const ColumnIcon = ({ size = 24, color = '#fff' }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M3 8l9-5 9 5z" fill={color} /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" stroke={color} strokeWidth="2.2" /><path d="M3 20h18" stroke={color} strokeWidth="2.4" /></svg>
);
export const TvIcon = ({ size = 24, color = '#fff' }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><rect x="2.5" y="6" width="19" height="14" rx="2" fill="none" stroke={color} strokeWidth="2" /><path d="M8 2l4 4 4-4" fill="none" stroke={color} strokeWidth="2" /></svg>
);
export const PlayIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M7 4l13 8-13 8z" fill={color} /></svg>);
export const PauseIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><rect x="5" y="4" width="5" height="16" fill={color} /><rect x="14" y="4" width="5" height="16" fill={color} /></svg>);
export const RestartIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M4 12a8 8 0 1 0 2.3-5.7" fill="none" stroke={color} strokeWidth="2.4" /><path d="M3 3v6h6" fill="none" stroke={color} strokeWidth="2.4" /></svg>);
export const ForwardIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" fill={color} /></svg>);
export const MuteIcon = ({ size = 24, color = '#fff', muted = false }: P & { muted?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M3 9h4l5-4v14l-5-4H3z" fill={color} />{muted ? <path d="M16 9l5 6M21 9l-5 6" stroke={color} strokeWidth="2.2" /> : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke={color} strokeWidth="2" />}</svg>
);
export const GearIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="3.2" fill="none" stroke={color} strokeWidth="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke={color} strokeWidth="2.2" /></svg>);
export const MenuIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" stroke={color} strokeWidth="2.6" /></svg>);
export const CheckIcon = ({ size = 24, color = '#0A0A26' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M4 12.5l5 5L20 6.5" fill="none" stroke={color} strokeWidth="3.2" /></svg>);
export const CrossIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M5 5l14 14M19 5L5 19" stroke={color} strokeWidth="3.2" /></svg>);
export const CupIcon = ({ size = 24, color = '#FFD23F' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M6 3h12v5a6 6 0 0 1-12 0z" fill={color} /><path d="M6 5H3v2a3 3 0 0 0 3 3M18 5h3v2a3 3 0 0 1-3 3" fill="none" stroke={color} strokeWidth="1.8" /><path d="M10 14h4v4h-4zM7 21h10v-3H7z" fill={color} /></svg>);
export const PhoneIcon = ({ size = 24, color = '#fff' }: P) => (<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><rect x="6" y="2" width="12" height="20" rx="2.5" fill="none" stroke={color} strokeWidth="2" /><circle cx="12" cy="18" r="1.2" fill={color} /></svg>);

export function ThemeIcon({ theme, size = 24, color = '#fff' }: { theme?: string; size?: number; color?: string }) {
  if (theme === 'sport') return <BallIcon size={size} color={color} />;
  if (theme === 'history') return <ColumnIcon size={size} color={color} />;
  if (theme === 'video') return <TvIcon size={size} color={color} />;
  return <FilmIcon size={size} color={color} />;
}
