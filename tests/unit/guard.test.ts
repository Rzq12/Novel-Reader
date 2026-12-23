import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { apiGuard } from '@/lib/auth/guard';
import { createSession } from '@/lib/auth/session';
import { T0, testDb } from '../helpers/db';

const PUBLIC = ['src/app/login/page.tsx', 'src/app/login/actions.ts', 'src/app/api/health/route.ts'];

test('setiap halaman, route, dan action memeriksa sesi', () => {
  const files = globSync('src/app/**/{page.tsx,route.ts,actions.ts}').filter((f) => !PUBLIC.includes(f));
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    const entries = code.match(/^export (default )?(async )?function \w+/gm) ?? [];
    const checks = code.match(/(requireSession|requireApiSession)\(/g) ?? [];
    expect(checks.length, `${file} punya ${entries.length} pintu masuk`).toBeGreaterThanOrEqual(Math.max(1, entries.length));
  }
});

const ORIGIN = 'https://novel.contoh.id';
const request = (method: string, token?: string, origin?: string) =>
  new Request(`${ORIGIN}/api/x`, {
    method,
    headers: { ...(token && { cookie: `__Host-sesi=${token}` }), ...(origin && { origin }) },
  });

test('API menolak tanpa sesi', () => {
  const db = testDb();
  expect(apiGuard(db, ORIGIN, request('GET'), T0)?.status).toBe(401);
  expect(apiGuard(db, ORIGIN, request('GET', 'palsu'), T0)?.status).toBe(401);
});

test('API menerima sesi yang sah', () => {
  const db = testDb();
  const token = createSession(db, T0);
  expect(apiGuard(db, ORIGIN, request('GET', token), T0)).toBeNull();
  expect(apiGuard(db, ORIGIN, request('POST', token, ORIGIN), T0)).toBeNull();
});

test('perubahan dari situs lain ditolak walau sesinya sah', () => {
  const db = testDb();
  const token = createSession(db, T0);
  expect(apiGuard(db, ORIGIN, request('POST', token, 'https://jahat.id'), T0)?.status).toBe(403);
  expect(apiGuard(db, ORIGIN, request('POST', token), T0)?.status).toBe(403);
});
