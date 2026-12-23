import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { BASE, HUES, SURFACES } from '@/lib/theme';
import { contrast } from '../helpers/contrast';

const MODES = ['light', 'dark'] as const;

test.each(MODES)('kontras teks %s memenuhi AA di semua latar', (mode) => {
  const { ink, muted, onHue, onSoft } = BASE[mode];
  const { bg, surface, elevated, hover, soft } = SURFACES[mode];
  const hues = Object.values(HUES).map((h) => h[mode]);
  const pairs = [
    ...[bg, surface, elevated].flatMap((back) => [ink, muted, ...hues].map((text) => [text, back])),
    ...[hover, soft].map((back) => [ink, back]),
    ...hues.map((back) => [onHue, back]),
    [onSoft, soft],
    [muted, soft],
  ] as [string, string][];
  for (const [text, back] of pairs) expect(contrast(text, back), `${text} di atas ${back}`).toBeGreaterThanOrEqual(4.5);
});

test('globals.css memakai nilai yang sama dengan theme.ts', () => {
  const css = readFileSync('src/app/globals.css', 'utf8').toLowerCase();
  const hexes = [BASE, SURFACES].flatMap((table) => MODES.flatMap((mode) => Object.values(table[mode])));
  for (const hex of [...hexes, ...Object.values(HUES).flatMap((h) => [h.light, h.dark])]) expect(css).toContain(hex.toLowerCase());
});
