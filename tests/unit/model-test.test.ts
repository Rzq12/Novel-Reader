import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, jobs } from '@/lib/db/schema';
import { usedToday } from '@/lib/jobs/quota';
import { getLane } from '@/lib/jobs/lanes';
import { claimNext, defer, enqueue } from '@/lib/jobs/queue';
import { getModelTest, startModelTest, testableChapters } from '@/lib/model-test';
import { getApiKey, getSettings, saveSettings } from '@/lib/settings';
import { applySettings } from '@/lib/settings-form';
import { stopLane } from '@/lib/jobs/lanes';
import { nextWibMidnight } from '@/lib/time';
import { createWorker } from '@/worker/worker';
import { SECRET, seedChapters, seedNovel, T0, testDb } from '../helpers/db';
import { goodAnswer, startFakeAi } from '../helpers/fake-ai';

let db: Db;
let chapterId: number;
let ai: Awaited<ReturnType<typeof startFakeAi>>;
let processNext: (lane: 'ai') => Promise<boolean>;

beforeEach(async () => {
  db = testDb();
  const ids = seedChapters(db, seedNovel(db), [1, 2]);
  chapterId = ids.get(1)!;
  db.update(chapters).set({ paragraphsSrc: null }).where(eq(chapters.id, ids.get(2)!)).run();
  ai = await startFakeAi((req) => (req.model === 'rusak' ? { status: 404 } : { text: goodAnswer(req) }));
  // Model utama sengaja belum dipilih: uji model dipakai untuk memilihnya.
  saveSettings(db, SECRET, { baseUrl: ai.baseUrl, apiKey: 'k' });
  ({ processNext } = createWorker({ db, secret: SECRET, now: () => T0, source: { get: async () => '' } }));
});
afterEach(() => ai.close());

test('membandingkan model tanpa mengubah terjemahan bab', async () => {
  const id = (startModelTest(db, chapterId, ['a', ' b ', 'a', '']) as { id: number }).id;
  while (await processNext('ai'));
  const result = getModelTest(db, id, T0)!;
  expect(result).toMatchObject({ number: 1, source: ['Text of chapter 1.'], pending: false });
  expect(result.results.map((r) => [r.model, r.title, r.paragraphs?.length, r.error])).toEqual([
    ['a', 'Judul Terjemahan', 1, null],
    ['b', 'Judul Terjemahan', 1, null],
  ]);
  expect(result.results[0]!.durationMs).toBeGreaterThanOrEqual(0);
  expect(usedToday(db, T0)).toBe(2);
  expect(db.select().from(chapters).where(eq(chapters.id, chapterId)).get()!.paragraphsId).toBeNull();
});

test('satu model gagal tidak menghentikan yang lain', async () => {
  const id = (startModelTest(db, chapterId, ['rusak', 'a']) as { id: number }).id;
  while (await processNext('ai'));
  const [bad, good] = getModelTest(db, id, T0)!.results;
  expect(bad!.error).toContain('rusak');
  expect(good!.paragraphs).toHaveLength(1);
  expect(getLane(db, 'ai').needsAction).toBe(false);
});

test('masukan yang salah ditolak', () => {
  expect(startModelTest(db, chapterId, [])).toHaveProperty('error');
  expect(startModelTest(db, chapterId, ['a', 'b', 'c', 'd'])).toHaveProperty('error');
  expect(startModelTest(db, chapterId + 1, ['a'])).toHaveProperty('error');
  expect(startModelTest(db, 999, ['a'])).toHaveProperty('error');
  expect(db.select().from(jobs).all()).toEqual([]);
});

test('kuota habis: uji menunggu dan diberi keterangan', async () => {
  saveSettings(db, SECRET, { dailyLimit: 1 });
  const id = (startModelTest(db, chapterId, ['a', 'b']) as { id: number }).id;
  while (await processNext('ai'));
  const result = getModelTest(db, id, T0)!;
  expect(result.pending).toBe(true);
  expect(result.results.map((r) => r.deferred)).toEqual([false, true]);
});

test('hanya bab yang teksnya sudah ada yang bisa diuji', () =>
  expect(testableChapters(db)).toEqual([{ id: chapterId, label: 'Novel contoh, bab 1' }]));

test('menaikkan batas harian melanjutkan bab yang ditunda ke besok', () => {
  enqueue(db, { type: 'translate_chapter', targetId: chapterId, priority: 0 });
  defer(db, claimNext(db, 'ai', T0)!.id, nextWibMidnight(T0));
  expect(claimNext(db, 'ai', T0)).toBeNull();
  applySettings(db, SECRET, { dailyLimit: 200 });
  expect(claimNext(db, 'ai', T0)?.targetId).toBe(chapterId);
});

test('menyimpan pengaturan melanjutkan jalur AI yang berhenti dan menjaga API key', () => {
  stopLane(db, 'ai', 'API key ditolak.');
  const { baseUrl, dailyLimit, windowSize, style } = getSettings(db);
  applySettings(db, SECRET, { baseUrl, dailyLimit, windowSize, style, mainModel: 'a', backupModel: null });
  expect(getLane(db, 'ai')).toMatchObject({ needsAction: false, notice: null });
  expect(getApiKey(db, SECRET)).toBe('k');
});
