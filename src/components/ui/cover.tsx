import type { Hue } from '@/lib/theme';

const DEFAULT_WIDTHS = [160, 320, 640];
const UPLOAD_WIDTHS = [160, 320, 640, 960];

/** Sampul 2:3. Karya tanpa sampul memakai ilustrasi bawaan sesuai warnanya. */
export function Cover(props: { hue: Hue; cover: string | null; alt: string; sizes: string; eager?: boolean; className?: string }) {
  const { hue, cover, alt, sizes, eager = false, className = '' } = props;
  const at = (width: number) => (cover ? `/media/${cover}/${width}` : `/covers/${hue}-${width}.webp`);
  return (
    <img
      src={at(320)}
      srcSet={(cover ? UPLOAD_WIDTHS : DEFAULT_WIDTHS).map((w) => `${at(w)} ${w}w`).join(', ')}
      sizes={sizes}
      alt={alt}
      width={320}
      height={480}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={`aspect-[2/3] w-full rounded-xs border border-line bg-surface object-cover ${className}`}
    />
  );
}
