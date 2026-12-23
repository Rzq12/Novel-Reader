/** Warna dari DESIGN.md. Nilai yang sama ditulis di src/app/globals.css dan dijaga oleh tes. */
export type Hue = 'lumut' | 'bata' | 'tembaga' | 'nila' | 'laut' | 'plum';
export type Mode = 'light' | 'dark';

export const HUES: Record<Hue, Record<Mode, string>> = {
  lumut: { light: '#2A6240', dark: '#8CCB9F' },
  bata: { light: '#9A3526', dark: '#F0A08E' },
  tembaga: { light: '#7E500C', dark: '#E0B263' },
  nila: { light: '#34468F', dark: '#A8B7F2' },
  laut: { light: '#0C5F69', dark: '#7CCAD3' },
  plum: { light: '#752B59', dark: '#E6A5CA' },
};

export const HUE_NAMES = Object.keys(HUES) as Hue[];

export const BASE: Record<Mode, { bg: string; surface: string; ink: string; muted: string }> = {
  light: { bg: '#F3F5F2', surface: '#E6EAE4', ink: '#1A201D', muted: '#55605A' },
  dark: { bg: '#12171A', surface: '#1D2428', ink: '#D6DCD8', muted: '#98A39D' },
};
