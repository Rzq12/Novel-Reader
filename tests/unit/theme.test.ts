import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { BASE, HUES } from '@/lib/theme';
import { contrast } from '../helpers/contrast';

test.each(['light', 'dark'] as const)('kontras %s memenuhi AA', (mode) => {
  const b = BASE[mode];
  for (const bg of [b.bg, b.surface])
    for (const fg of [b.ink, b.muted, ...Object.values(HUES).map((h) => h[mode])])
      expect(contrast(fg, bg), `${fg} di atas ${bg}`).toBeGreaterThanOrEqual(4.5);
});

test('globals.css memakai nilai yang sama dengan theme.ts', () => {
  const css = readFileSync('src/app/globals.css', 'utf8').toLowerCase();
  const hexes = [
    ...Object.values(BASE).flatMap((b) => Object.values(b)),
    ...Object.values(HUES).flatMap((h) => [h.light, h.dark]),
  ];
  for (const hex of hexes) expect(css).toContain(hex.toLowerCase());
});
