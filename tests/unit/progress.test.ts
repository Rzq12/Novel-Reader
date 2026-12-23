import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, jobs, readingHistory, readingProgress } from '@/lib/db/schema';
import { claimNext, defer } from '@/lib/jobs/queue';
import { openChapter } from '@/lib/jobs/reading';
import { DEFAULT_PREFS, readPrefs } from '@/lib/prefs';
import { saveProgress, startReading } from '@/lib/progress';
import { getChapterPage, getReadingStatus } from '@/lib/reading-page';
import { saveSettings } from '@/lib/settings';
import { nextWibMidnight } from '@/lib/time';
import { addMinutes, OWNER, SECRET, seedChapters, seedNovel, seedUser, T0, testDb } from '../helpers/db';

const U = OWNER.id;
let db: Db;
let novelId: number;
let ids: Map<number, number>;
const id = (n: number) => ids.get(n)!;
const progress = () => db.select().from(readingProgress).all();

beforeEach(() => {
  db = testDb();
  novelId = seedNovel(db);
  ids = seedChapters(db, novelId, [1, 2, 5]);
  db.update(chapters).set({ paragraphsSrc: ['a', 'b', 'c'] }).run();
  saveSettings(db, SECRET, { apiKey: 'k', mainModel: 'm' });
});

test('membuka bab baru mulai dari atas, membuka bab yang sama menjaga posisi', () => {
  startReading(db, U, id(1), T0);
  expect(saveProgress(db, U, id(1), 2, T0)).toBe(true);
  startReading(db, U, id(1), addMinutes(T0, 5));
  expect(progress()).toMatchObject([{ novelId, chapterId: id(1), paragraph: 2, updatedAt: addMinutes(T0, 5).getTime() }]);
  startReading(db, U, id(2), addMinutes(T0, 6));
  expect(progress()).toMatchObject([{ chapterId: id(2), paragraph: 0 }]);
});

test.each([-1, 3, 1.5, Number.NaN])('posisi %s ditolak', (paragraph) => {
  expect(saveProgress(db, U, id(1), paragraph, T0)).toBe(false);
  expect(progress()).toEqual([]);
});

test('posisi untuk bab yang tidak ada ditolak', () => expect(saveProgress(db, U, 999, 0, T0)).toBe(false));

test('menyiapkan halaman bab tidak menambah pekerjaan dan tidak mengubah posisi', () => {
  const page = getChapterPage(db, OWNER, novelId, 2, T0)!;
  expect(page).toMatchObject({ number: 2, prev: 1, next: 5, paragraph: 0, status: { state: 'belum_diambil' } });
  expect(getChapterPage(db, OWNER, novelId, 5, T0)!.next).toBeNull();
  expect(getChapterPage(db, OWNER, novelId, 1, T0)!.prev).toBeNull();
  expect(getChapterPage(db, OWNER, novelId, 3, T0)).toBeNull();
  expect(db.select().from(jobs).all()).toEqual([]);
  expect(progress()).toEqual([]);
});

test('posisi terakhir ikut hanya di bab yang terakhir dibaca', () => {
  saveProgress(db, U, id(2), 1, T0);
  expect(getChapterPage(db, OWNER, novelId, 2, T0)!.paragraph).toBe(1);
  expect(getChapterPage(db, OWNER, novelId, 1, T0)!.paragraph).toBe(0);
});

test('status saat kuota habis, gagal, dan tertahan', () => {
  openChapter(db, id(1));
  expect(getReadingStatus(db, OWNER, id(1), T0)).toMatchObject({ state: 'antre', hasSource: true, deferredUntil: null, notice: null });
  defer(db, claimNext(db, 'ai', T0)!.id, nextWibMidnight(T0));
  expect(getReadingStatus(db, OWNER, id(1), T0)!.deferredUntil).toBe(nextWibMidnight(T0).getTime());
  db.update(chapters).set({ translateError: 'Tidak lengkap.' }).where(eq(chapters.id, id(2))).run();
  expect(getReadingStatus(db, OWNER, id(2), T0)).toMatchObject({ state: 'gagal', error: 'Tidak lengkap.' });
  saveSettings(db, SECRET, { mainModel: null });
  expect(getReadingStatus(db, OWNER, id(1), T0)!.notice).toMatchObject({ text: expect.stringContaining('Model AI'), action: 'settings' });
  expect(getReadingStatus(db, OWNER, 999, T0)).toBeNull();
});

test('kemajuan tiap pengguna terpisah', () => {
  const reader = seedUser(db);
  saveProgress(db, U, id(2), 1, T0);
  saveProgress(db, reader.id, id(1), 2, T0);
  expect(getChapterPage(db, OWNER, novelId, 2, T0)!.paragraph).toBe(1);
  expect(getChapterPage(db, reader, novelId, 2, T0)!.paragraph).toBe(0);
  expect(getChapterPage(db, reader, novelId, 1, T0)!.paragraph).toBe(2);
});

test('waktu baca dihitung dari jeda yang wajar, satu baris per bab per hari', () => {
  startReading(db, U, id(1), T0);
  saveProgress(db, U, id(1), 1, addMinutes(T0, 2));
  // Ditinggal satu jam: tidak dihitung sebagai waktu baca.
  saveProgress(db, U, id(1), 2, addMinutes(T0, 62));
  saveProgress(db, U, id(1), 2, addMinutes(T0, 63), true);
  expect(db.select().from(readingHistory).all()).toMatchObject([{ day: '2026-12-23', seconds: 180 }]);
  saveProgress(db, U, id(1), 0, addMinutes(T0, 1440));
  expect(db.select().from(readingHistory).all()).toHaveLength(2);
  expect(progress()).toMatchObject([{ paragraph: 0, finished: true }]);
});

test('pengaturan baca yang rusak memakai nilai awal', () => {
  expect(readPrefs(undefined)).toEqual(DEFAULT_PREFS);
  expect(readPrefs('%%%rusak')).toEqual(DEFAULT_PREFS);
  expect(readPrefs(JSON.stringify({ theme: 'ungu', fontSize: 900, lineHeight: 'x', width: 'raksasa', justify: 'ya' }))).toEqual({
    ...DEFAULT_PREFS,
    fontSize: 26,
  });
  expect(readPrefs(JSON.stringify({ theme: 'dark', fontSize: 22, lineHeight: 1.5 }))).toEqual({
    ...DEFAULT_PREFS,
    theme: 'dark',
    fontSize: 22,
    lineHeight: 1.5,
  });
});
