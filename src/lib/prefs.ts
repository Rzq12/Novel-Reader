/** Pengaturan baca. Disimpan di akun, dengan salinan di cookie supaya halaman pertama langsung benar. */
export type Theme = 'system' | 'light' | 'dark';
export type ReadingFont = 'literata' | 'sofia';
export type ReadingWidth = 'sempit' | 'sedang' | 'lebar';
export type ComicMode = 'gulir' | 'halaman';

export interface Prefs {
  theme: Theme;
  fontSize: number;
  lineHeight: number;
  font: ReadingFont;
  width: ReadingWidth;
  justify: boolean;
  /** Garis tipis di bawah bilah atas yang menunjukkan kemajuan. */
  hairline: boolean;
  /** Kembali ke posisi terakhir saat bab dibuka lagi. */
  restore: boolean;
  /** Warna aksen mengikuti warna karya. */
  accent: boolean;
  /** Tombol panah kiri dan kanan berpindah bab. */
  keyboard: boolean;
  comicMode: ComicMode;
}

export const PREFS_COOKIE = 'baca';
export const PREFS_SECONDS = 365 * 86_400;
export const DEFAULT_PREFS: Prefs = {
  theme: 'system',
  fontSize: 19,
  lineHeight: 1.7,
  font: 'literata',
  width: 'sedang',
  justify: false,
  hairline: true,
  restore: true,
  accent: true,
  keyboard: true,
  comicMode: 'gulir',
};
export const FONT_SIZE = { min: 16, max: 26, step: 1 };
export const LINE_HEIGHT = { min: 1.4, max: 2, step: 0.1 };
/** Lebar kolom baca, ikut membesar bersama hurufnya. `sedang` kira-kira 60 karakter per baris. */
export const WIDTHS: Record<ReadingWidth, string> = { sempit: '24em', sedang: '28.25em', lebar: '34em' };

const within = (value: unknown, { min, max }: { min: number; max: number }, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

export function cleanPrefs(raw: Partial<Record<keyof Prefs, unknown>>): Prefs {
  const d = DEFAULT_PREFS;
  return {
    theme: oneOf(raw.theme, ['system', 'light', 'dark'], d.theme),
    fontSize: within(raw.fontSize, FONT_SIZE, d.fontSize),
    lineHeight: within(raw.lineHeight, LINE_HEIGHT, d.lineHeight),
    font: oneOf(raw.font, ['literata', 'sofia'], d.font),
    width: oneOf(raw.width, ['sempit', 'sedang', 'lebar'], d.width),
    justify: flag(raw.justify, d.justify),
    hairline: flag(raw.hairline, d.hairline),
    restore: flag(raw.restore, d.restore),
    accent: flag(raw.accent, d.accent),
    keyboard: flag(raw.keyboard, d.keyboard),
    comicMode: oneOf(raw.comicMode, ['gulir', 'halaman'], d.comicMode),
  };
}

export function readPrefs(cookie: string | undefined): Prefs {
  try {
    const raw: unknown = JSON.parse(cookie ?? '');
    return raw && typeof raw === 'object' ? cleanPrefs(raw) : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}
