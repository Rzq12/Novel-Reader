/** Warna dari DESIGN.md. Nilai yang sama ditulis di src/app/globals.css dan dijaga oleh tes. */
export type Hue = 'lumut' | 'bata' | 'tembaga' | 'nila' | 'laut' | 'plum';
export type Mode = 'light' | 'dark';

export const HUES: Record<Hue, Record<Mode, string>> = {
  lumut: { light: '#2A6240', dark: '#7EB88F' },
  bata: { light: '#9A3526', dark: '#F0A08E' },
  tembaga: { light: '#7E500C', dark: '#E0B263' },
  nila: { light: '#34468F', dark: '#A8B7F2' },
  laut: { light: '#0C5F69', dark: '#7CCAD3' },
  plum: { light: '#752B59', dark: '#E6A5CA' },
};

export const HUE_NAMES = Object.keys(HUES) as Hue[];

/** Latar yang memuat teks, dari yang paling dasar. */
export const SURFACES: Record<Mode, { bg: string; surface: string; elevated: string; hover: string; soft: string }> = {
  light: { bg: '#F3F5F2', surface: '#E6EAE4', elevated: '#FAFBF9', hover: '#DCE1D9', soft: '#DCE9E0' },
  dark: { bg: '#12171A', surface: '#1D2428', elevated: '#242D32', hover: '#293339', soft: '#1C3B28' },
};

export const BASE: Record<Mode, { ink: string; muted: string; onHue: string; onSoft: string; outline: string; line: string }> = {
  light: { ink: '#1A201D', muted: '#55605A', onHue: '#FFFFFF', onSoft: '#143822', outline: '#C5CDC3', line: '#D8DFD6' },
  dark: { ink: '#D6DCD8', muted: '#98A39D', onHue: '#0B2415', onSoft: '#D6DCD8', outline: '#323C42', line: '#262F34' },
};
