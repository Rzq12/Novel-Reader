import { and, asc, eq, inArray } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, jobs, type JobType, type Lane } from '@/lib/db/schema';
import { claimNext, complete } from '@/lib/jobs/queue';
import { chapterState, neighbors, openChapter, retryChapter } from '@/lib/jobs/reading';
import { saveSettings } from '@/lib/settings';
import { SECRET, seedChapters, seedNovel, T0, testDb } from '../helpers/db';

let db: Db;
let ids: Map<number, number>;
const id = (n: number) => ids.get(n)!;
const queued = (type: JobType) =>
  db
    .select({ n: chapters.number })
    .from(jobs)
    .innerJoin(chapters, eq(chapters.id, jobs.targetId))
    .where(and(eq(jobs.type, type), inArray(jobs.status, ['queued', 'running'])))
    .orderBy(asc(chapters.number))
    .all()
    .map((r) => r.n);
const claim = (lane: Lane) => {
  const job = claimNext(db, lane, T0);
  return [...ids].find(([, value]) => value === job?.targetId)?.[0];
};
const set = (n: number, patch: Partial<typeof chapters.$inferInsert>) =>
  db.update(chapters).set(patch).where(eq(chapters.id, id(n))).run();

beforeEach(() => {
  db = testDb();
  ids = seedChapters(db, seedNovel(db), [1, 2, 4, 5, 9, 10, 11]);
});

test('jendela mengikuti urutan bab yang ada', () => {
  openChapter(db, id(2));
  expect(queued('translate_chapter')).toEqual([2, 4, 5, 9, 10, 11]);
  expect(queued('fetch_chapter')).toEqual([]);
});

test('ukuran jendela mengikuti pengaturan', () => {
  saveSettings(db, SECRET, { windowSize: 0 });
  openChapter(db, id(2));
  expect(queued('translate_chapter')).toEqual([2]);
});

test('bab tanpa teks asli diambil dulu', () => {
  set(4, { paragraphsSrc: null });
  openChapter(db, id(2));
  expect(queued('fetch_chapter')).toEqual([4]);
});

test('membuka dua kali tidak menggandakan pekerjaan', () => {
  openChapter(db, id(2));
  openChapter(db, id(2));
  expect(queued('translate_chapter')).toHaveLength(6);
});

test('bab yang dibuka menyalip antrean, begitu juga bab di depannya', () => {
  openChapter(db, id(1));
  openChapter(db, id(9));
  expect([claim('ai'), claim('ai'), claim('ai'), claim('ai')]).toEqual([9, 10, 11, 1]);
});

test('bab selesai dan gagal dilewati', () => {
  set(4, { paragraphsId: ['Sudah.'] });
  set(5, { translateError: 'gagal' });
  set(9, { paragraphsSrc: null, fetchError: 'gagal' });
  openChapter(db, id(2));
  expect(queued('translate_chapter')).toEqual([2, 10, 11]);
  expect(queued('fetch_chapter')).toEqual([]);
});

test('coba lagi menghapus galat dan antre paling depan', () => {
  openChapter(db, id(1));
  set(11, { paragraphsSrc: null, fetchError: 'gagal' });
  retryChapter(db, id(11));
  expect(claim('source')).toBe(11);
  expect(queued('translate_chapter')).toContain(11);
  expect(chapterState(db, id(11))).toBe('antre');
});

test('status bab', () => {
  expect(chapterState(db, id(1))).toBe('belum_diambil');
  openChapter(db, id(1));
  expect(chapterState(db, id(1))).toBe('antre');
  complete(db, claimNext(db, 'ai', T0)!.id);
  set(1, { paragraphsId: ['Sudah.'] });
  expect(chapterState(db, id(1))).toBe('diterjemahkan');
  set(2, { translateError: 'gagal' });
  expect(chapterState(db, id(2))).toBe('gagal');
});

test('bab sebelum dan sesudah', () => {
  expect(neighbors(db, id(1))).toEqual({ prev: null, next: 2 });
  expect(neighbors(db, id(4))).toEqual({ prev: 2, next: 5 });
  expect(neighbors(db, id(11))).toEqual({ prev: 10, next: null });
});

test('membuka bab yang tidak ada tidak menambah pekerjaan', () => {
  openChapter(db, 9999);
  expect(db.select().from(jobs).all()).toEqual([]);
});

test('melihat-lihat banyak bab tidak menghabiskan kuota untuk bab yang tidak dibuka', () => {
  ids = seedChapters(db, seedNovel(db, 'lain'), Array.from({ length: 60 }, (_, i) => i + 1));
  for (const n of [1, 10, 20, 30]) openChapter(db, id(n));
  expect(queued('translate_chapter')).toEqual([1, 10, 20, 30, 31, 32, 33, 34, 35]);
});

test('bab yang sedang dikerjakan atau sudah memotong kuota tidak dibatalkan', () => {
  openChapter(db, id(1));
  claimNext(db, 'ai', T0); // bab 1
  claimNext(db, 'ai', T0); // bab 2
  db.update(jobs).set({ quotaDate: '2026-12-23' }).where(eq(jobs.targetId, id(4))).run();
  openChapter(db, id(9));
  expect(queued('translate_chapter')).toEqual([1, 2, 4, 9, 10, 11]);
});
