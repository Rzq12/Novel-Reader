import { expect, test } from 'vitest';
import { getLane } from '@/lib/jobs/lanes';
import {
  createSourceClient,
  SourceBlockedError,
  SourceNotFoundError,
  SourceTransientError,
  USER_AGENT,
} from '@/lib/sources/hangulplanet/client';
import { T0, testDb } from '../helpers/db';

const NOVEL = 'https://hangulplanet.com/novel/abc';
const ROBOTS = 'https://hangulplanet.com/robots.txt';
type Reply = () => Response | Promise<Response>;

function setup(pages: Record<string, Reply> = {}, db = testDb(), start = T0.getTime()) {
  const state = { clock: start, sleeps: [] as number[], calls: [] as { url: string; at: number; init: RequestInit }[] };
  const replies: Record<string, Reply> = {
    [ROBOTS]: () => new Response('User-agent: *\nDisallow: /api'),
    ...pages,
  };
  const client = createSourceClient({
    db,
    now: () => new Date(state.clock),
    sleep: async (ms) => {
      state.sleeps.push(ms);
      state.clock += ms;
    },
    fetch: async (input, init) => {
      const url = String(input);
      state.calls.push({ url, at: state.clock, init: init! });
      return (replies[url] ?? (() => new Response('ok')))();
    },
  });
  return { ...state, state, client, db };
}
const urls = (s: { calls: { url: string }[] }) => s.calls.map((c) => c.url);

test('jarak antarpermintaan minimal 5 detik, juga setelah client dibuat ulang', async () => {
  const a = setup();
  await a.client.get(NOVEL);
  await a.client.get(`${NOVEL}?cpage=2`);
  const b = setup({}, a.db, a.state.clock + 1000);
  await b.client.get(`${NOVEL}?cpage=3`);
  const times = [...a.state.calls, ...b.state.calls].map((c) => c.at);
  expect(times).toHaveLength(4);
  for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(5000);
});

test('memakai nama bot yang jujur', async () => {
  const s = setup();
  await s.client.get(NOVEL);
  expect(USER_AGENT).toBe('NovelReader/1.0 (personal reading app)');
  for (const call of s.calls) expect(new Headers(call.init.headers).get('user-agent')).toBe(USER_AGENT);
});

test.each(['http://127.0.0.1/', 'https://contoh.com/novel/abc', 'https://hangulplanet.com/admin'])(
  'redirect ke %s tidak diikuti',
  async (location) => {
    const s = setup({ [NOVEL]: () => new Response(null, { status: 302, headers: { location } }) });
    await expect(s.client.get(NOVEL)).rejects.toThrow();
    expect(urls(s)).toEqual([ROBOTS, NOVEL]);
  },
);

test('redirect di dalam situs diikuti, paling banyak 3 kali', async () => {
  const to = (n: number) => () => new Response(null, { status: 301, headers: { location: `/novel/r${n}` } });
  const s = setup({ [NOVEL]: to(1), 'https://hangulplanet.com/novel/r1': () => new Response('sampai') });
  expect(await s.client.get(NOVEL)).toBe('sampai');
  const loop = setup({ [NOVEL]: () => new Response(null, { status: 301, headers: { location: NOVEL } }) });
  await expect(loop.client.get(NOVEL)).rejects.toThrow();
  expect(loop.calls.length).toBe(1 + 4);
});

test('alamat di luar daftar tidak pernah diminta', async () => {
  const s = setup();
  await expect(s.client.get('https://sakuraze.vercel.app/novel/abc')).rejects.toThrow();
  expect(s.calls).toHaveLength(0);
});

test('robots.txt dipatuhi dan jalur dihentikan', async () => {
  const s = setup({ [ROBOTS]: () => new Response('User-agent: *\nDisallow: /novel') });
  await expect(s.client.get(NOVEL)).rejects.toThrow(SourceBlockedError);
  expect(urls(s)).toEqual([ROBOTS]);
  expect(getLane(s.db, 'source')).toMatchObject({ needsAction: true, notice: expect.stringContaining('robots.txt') });
});

test('robots.txt dibaca ulang setelah 24 jam', async () => {
  const s = setup();
  await s.client.get(NOVEL);
  s.state.clock += 23 * 3_600_000;
  await s.client.get(NOVEL);
  expect(urls(s).filter((u) => u === ROBOTS)).toHaveLength(1);
  s.state.clock += 2 * 3_600_000;
  await s.client.get(NOVEL);
  expect(urls(s).filter((u) => u === ROBOTS)).toHaveLength(2);
});

test('robots.txt 404 berarti boleh, 5xx berarti tunggu', async () => {
  const none = setup({ [ROBOTS]: () => new Response('', { status: 404 }) });
  expect(await none.client.get(NOVEL)).toBe('ok');
  const down = setup({ [ROBOTS]: () => new Response('', { status: 500 }) });
  await expect(down.client.get(NOVEL)).rejects.toThrow(SourceTransientError);
  expect(urls(down)).toEqual([ROBOTS]);
});

test.each([
  ['403', () => new Response('', { status: 403 })],
  ['429', () => new Response('', { status: 429 })],
  ['CAPTCHA', () => new Response('<title>Just a moment...</title><script>window._cf_chl_opt={}</script>')],
  ['tantangan Cloudflare', () => new Response('', { status: 503, headers: { 'cf-mitigated': 'challenge' } })],
])('%s menghentikan jalur dan memberi tahu pemilik', async (_, reply) => {
  const s = setup({ [NOVEL]: reply });
  await expect(s.client.get(NOVEL)).rejects.toThrow(SourceBlockedError);
  expect(getLane(s.db, 'source')).toMatchObject({
    needsAction: true,
    notice: 'HangulPlanet menolak permintaan, jadi pengambilan dihentikan.',
  });
});

test('dialog "Just a moment" di dalam bab bukan CAPTCHA', async () => {
  const s = setup({ [NOVEL]: () => new Response('<p>Just a moment, he said.</p>') });
  expect(await s.client.get(NOVEL)).toContain('Just a moment');
  expect(getLane(s.db, 'source').needsAction).toBe(false);
});

test('404, 5xx, dan gangguan jaringan dibedakan', async () => {
  await expect(setup({ [NOVEL]: () => new Response('', { status: 404 }) }).client.get(NOVEL)).rejects.toThrow(SourceNotFoundError);
  await expect(setup({ [NOVEL]: () => new Response('', { status: 502 }) }).client.get(NOVEL)).rejects.toThrow(SourceTransientError);
  await expect(
    setup({ [NOVEL]: () => Promise.reject(new TypeError('fetch failed')) }).client.get(NOVEL),
  ).rejects.toThrow(SourceTransientError);
});

test('halaman di atas 5 MB dihentikan', async () => {
  let sent = 0;
  const endless = new ReadableStream({
    pull(c) {
      sent += 1_000_000;
      c.enqueue(new Uint8Array(1_000_000));
    },
  });
  await expect(setup({ [NOVEL]: () => new Response(endless) }).client.get(NOVEL)).rejects.toThrow('5 MB');
  expect(sent).toBeLessThan(8_000_000);
});
