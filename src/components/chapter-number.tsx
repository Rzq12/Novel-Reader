/** Ciri khas tampilan: nomor bab besar dengan warna novel. */
const SIZES = {
  hero: ['text-[8rem]', 'text-[6.5rem]', 'text-[5rem]'],
  chapter: ['text-[9rem]', 'text-[9rem]', 'text-[7rem]'],
  row: ['text-5xl', 'text-4xl', 'text-3xl'],
} as const;

export function ChapterNumber({ value, size }: { value: number; size: keyof typeof SIZES }) {
  const digits = String(value).length;
  const scale = SIZES[size][digits <= 2 ? 0 : digits === 3 ? 1 : 2];
  return (
    <span aria-hidden="true" className={`block font-display font-extrabold leading-[0.8] tabular-nums text-hue ${scale}`}>
      {value}
    </span>
  );
}
