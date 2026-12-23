import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { apiGuard } from '@/lib/auth/guard';
import { createSession } from '@/lib/auth/session';
import { addMinutes, OWNER, seedUser, T0, testDb } from '../helpers/db';

const PUBLIC = [
  'src/app/(masuk)/login/page.tsx',
  'src/app/(masuk)/login/actions.ts',
  'src/app/(masuk)/daftar/page.tsx',
  'src/app/(masuk)/daftar/actions.ts',
  'src/app/api/health/route.ts',
];
const doors = () =>
  globSync('src/app/**/{page.tsx,route.ts,actions.ts}')
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => !PUBLIC.includes(f));

function expectChecks(files: string[], pattern: RegExp): void {
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    const entries = code.match(/^export (default )?(async )?function \w+/gm) ?? [];
    const checks = code.match(pattern) ?? [];
    expect(checks.length, `${file} punya ${entries.length} pintu masuk`).toBeGreaterThanOrEqual(Math.max(1, entries.length));
  }
}

test('setiap halaman, route, dan action memeriksa sesi', () =>
  expectChecks(doors(), /(requireSession|requireAdmin|requireApiSession|requireImageSession|requireApiAdmin)\(/g));

test('setiap halaman, route, dan action pengelolaan memeriksa peran admin', () =>
  expectChecks(doors().filter((f) => /\/admin\//.test(f)), /(requireAdmin|requireApiAdmin)\(/g));

const ORIGIN = 'https://novel.contoh.id';
const request = (method: string, token?: string, origin?: string) =>
  new Request(`${ORIGIN}/api/x`, {
    method,
    headers: { ...(token && { cookie: `__Host-sesi=${token}` }), ...(origin && { origin }) },
  });
const status = (result: ReturnType<typeof apiGuard>) => (result instanceof Response ? result.status : result.username);

test('API menolak tanpa sesi', () => {
  const db = testDb();
  expect(status(apiGuard(db, ORIGIN, request('GET'), T0))).toBe(401);
  expect(status(apiGuard(db, ORIGIN, request('GET', 'palsu'), T0))).toBe(401);
});

test('API menerima sesi yang sah', () => {
  const db = testDb();
  const token = createSession(db, OWNER.id, T0);
  expect(status(apiGuard(db, ORIGIN, request('GET', token), T0))).toBe('admin');
  expect(status(apiGuard(db, ORIGIN, request('POST', token, ORIGIN), T0))).toBe('admin');
});

test('perubahan dari situs lain ditolak walau sesinya sah', () => {
  const db = testDb();
  const token = createSession(db, OWNER.id, T0);
  expect(status(apiGuard(db, ORIGIN, request('POST', token, 'https://jahat.id'), T0))).toBe(403);
  expect(status(apiGuard(db, ORIGIN, request('POST', token), T0))).toBe(403);
});

test('pembaca biasa ditolak di API pengelolaan', () => {
  const db = testDb();
  const reader = createSession(db, seedUser(db).id, T0);
  const owner = createSession(db, OWNER.id, T0);
  expect(status(apiGuard(db, ORIGIN, request('POST', reader, ORIGIN), T0, 'admin'))).toBe(403);
  expect(status(apiGuard(db, ORIGIN, request('GET', reader), T0, 'admin'))).toBe(403);
  expect(status(apiGuard(db, ORIGIN, request('POST', owner, ORIGIN), T0, 'admin'))).toBe('admin');
});

test('permintaan yang membanjir dibatasi per pengguna, lalu pulih', () => {
  const db = testDb();
  const [noisy, calm] = ['ramai', 'tenang'].map((name) => createSession(db, seedUser(db, name).id, addMinutes(T0, 60)));
  const at = addMinutes(T0, 61);
  const results = Array.from({ length: 300 }, () => status(apiGuard(db, ORIGIN, request('GET', noisy), at)));
  expect(results.filter((r) => r === 'ramai')).toHaveLength(240);
  expect(results.at(-1)).toBe(429);
  expect(status(apiGuard(db, ORIGIN, request('GET', calm), at))).toBe('tenang');
  expect(status(apiGuard(db, ORIGIN, request('GET', noisy), addMinutes(at, 1)))).toBe('ramai');
});
