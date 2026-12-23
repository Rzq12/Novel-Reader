import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, jobs, novels, readingProgress } from '@/lib/db/schema';
import { complete } from '@/lib/jobs/queue';
import { openChapter } from '@/lib/jobs/reading';
import { addNovel, getNovelPage, listShelf } from '@/lib/novels';
import { seedChapters, seedNovel, testDb } from '../helpers/db';

let db: Db;
beforeEach(() => void (db = testDb()));
const url = (slug: string) => `https://hangulplanet.com/novel/${slug}`;
const added = (slug: string) => (addNovel(db, url(slug)) as { id: number }).id;
const read = (novelId: number, chapterId: number, at: number) =>
  db.insert(readingProgress).values({ novelId, chapterId, paragraph: 0, updatedAt: at }).run();

test('tautan yang sama dua kali memakai novel yang sama', () => {
  const id = added('a');
  expect(addNovel(db, `${url('a')}/chapter-3`)).toEqual({ id });
  expect(db.select().from(jobs).all()).toMatchObject([{ type: 'refresh_novel', targetId: id }]);
});

test('tautan situs lain ditolak', () => {
  expect(addNovel(db, 'https://sakuraze.vercel.app/novel/a')).toEqual({ error: 'Tautan ini bukan halaman novel HangulPlanet.' });
  expect(db.select().from(novels).all()).toEqual([]);
});

test('judul sementara dari alamat, sampai data aslinya diambil', () => {
  added('a-hero-returns');
  expect(listShelf(db)[0]).toMatchObject({ title: 'A hero returns', loading: true, total: 0, current: null });
});

test('enam novel pertama mendapat enam warna berbeda', () => {
  for (const slug of 'abcdefg') added(slug);
  const hues = db.select({ hue: novels.hue }).from(novels).all().map((n) => n.hue);
  expect(new Set(hues.slice(0, 6)).size).toBe(6);
  expect(hues[6]).toBe(hues[0]);
});

test('rak diurutkan dari yang terakhir dibaca', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((slug) => seedNovel(db, slug)) as [number, number, number];
  const ids = [a, b].map((novel) => seedChapters(db, novel, [3, 4]));
  read(a, ids[0]!.get(4)!, 100);
  read(b, ids[1]!.get(3)!, 200);
  seedChapters(db, c, [5, 6]);
  expect(listShelf(db)).toMatchObject([
    { id: b, started: true, total: 2, current: { number: 3 } },
    { id: a, started: true, current: { number: 4 } },
    { id: c, started: false, current: { number: 5 } },
  ]);
});

test('halaman novel: status bab, 100 bab per halaman, dibuka di halaman bacaan terakhir', () => {
  const novel = seedNovel(db);
  const ids = seedChapters(db, novel, Array.from({ length: 150 }, (_, i) => i + 1));
  openChapter(db, ids.get(120)!);
  db.update(chapters).set({ paragraphsId: ['x'], titleId: 'Judul Indonesia' }).where(eq(chapters.id, ids.get(120)!)).run();
  db.update(chapters).set({ translateError: 'gagal' }).where(eq(chapters.id, ids.get(130)!)).run();
  read(novel, ids.get(120)!, 1);
  const page = getNovelPage(db, novel)!;
  expect(page).toMatchObject({ page: 2, pages: 2, total: 150, current: { number: 120 }, started: true });
  expect(page.chapters).toHaveLength(50);
  const state = (n: number) => page.chapters.find((c) => c.number === n);
  expect(state(120)).toMatchObject({ state: 'diterjemahkan', title: 'Judul Indonesia' });
  expect(state(121)).toMatchObject({ state: 'antre', title: 'Chapter 121' });
  expect(state(130)).toMatchObject({ state: 'gagal' });
  expect(state(140)).toMatchObject({ state: 'belum_diambil' });
  expect(getNovelPage(db, novel, 1)!.chapters[0]).toMatchObject({ number: 1 });
  expect(getNovelPage(db, novel, 99)!.page).toBe(2);
  expect(getNovelPage(db, 999)).toBeNull();
});

test('keterangan memuat berakhir setelah daftar bab selesai diambil', () => {
  const id = added('a');
  expect(getNovelPage(db, id)!.loading).toBe(true);
  complete(db, db.select().from(jobs).get()!.id);
  expect(getNovelPage(db, id)!.loading).toBe(false);
});
