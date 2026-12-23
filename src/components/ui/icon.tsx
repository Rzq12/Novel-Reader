import { ICONS, type IconName } from './icons';

export type { IconName };

/** Ikon hiasan. Kalau tidak didampingi teks, beri `aria-label` pada tombol atau tautannya. */
export function Icon({ name, size = 18, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 -960 960 960" fill="currentColor" className={`shrink-0 ${className}`}>
      <path d={ICONS[name]} />
    </svg>
  );
}
