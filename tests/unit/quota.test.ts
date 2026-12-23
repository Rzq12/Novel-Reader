import { expect, test } from 'vitest';
import { enqueue } from '@/lib/jobs/queue';
import { reserveQuota, usedToday } from '@/lib/jobs/quota';
import { nextWibMidnight } from '@/lib/time';
import { T0, testDb } from '../helpers/db';

test('kuota dipotong sekali per pekerjaan per hari', () => {
  const db = testDb();
  const a = enqueue(db, { type: 'translate_chapter', targetId: 1, priority: 0 });
  const b = enqueue(db, { type: 'translate_chapter', targetId: 2, priority: 0 });
  expect(reserveQuota(db, a, 1, T0)).toBe(true);
  expect(reserveQuota(db, a, 1, T0)).toBe(true);
  expect(reserveQuota(db, b, 1, T0)).toBe(false);
  expect(usedToday(db, T0)).toBe(1);
  expect(reserveQuota(db, b, 1, nextWibMidnight(T0))).toBe(true);
  expect(usedToday(db, nextWibMidnight(T0))).toBe(1);
});
