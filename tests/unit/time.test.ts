import { expect, test } from 'vitest';
import { nextWibMidnight, wibDate } from '@/lib/time';

test('batas hari WIB', () => {
  expect(wibDate(new Date('2026-12-23T16:59:59Z'))).toBe('2026-12-23');
  expect(wibDate(new Date('2026-12-23T17:00:00Z'))).toBe('2026-12-24');
});

test('tengah malam WIB berikutnya', () => {
  expect(nextWibMidnight(new Date('2026-12-23T16:59:59Z')).toISOString()).toBe('2026-12-23T17:00:00.000Z');
  expect(nextWibMidnight(new Date('2026-12-23T17:00:00Z')).toISOString()).toBe('2026-12-24T17:00:00.000Z');
});
