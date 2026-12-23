/** Pengaturan baca, disimpan per perangkat di cookie. */
export type Theme = 'system' | 'light' | 'dark';
export interface Prefs {
  theme: Theme;
  fontSize: number;
  lineHeight: number;
}

export const PREFS_COOKIE = 'baca';
export const DEFAULT_PREFS: Prefs = { theme: 'system', fontSize: 19, lineHeight: 1.7 };
export const FONT_SIZE = { min: 16, max: 26, step: 1 };
export const LINE_HEIGHT = { min: 1.4, max: 2, step: 0.1 };

const within = (value: unknown, { min, max }: { min: number; max: number }, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function readPrefs(cookie: string | undefined): Prefs {
  try {
    const raw = JSON.parse(cookie ?? '') as Partial<Record<keyof Prefs, unknown>>;
    return {
      theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'system',
      fontSize: within(raw.fontSize, FONT_SIZE, DEFAULT_PREFS.fontSize),
      lineHeight: within(raw.lineHeight, LINE_HEIGHT, DEFAULT_PREFS.lineHeight),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}
