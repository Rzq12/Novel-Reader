import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, novels, type Rights } from '@/lib/db/schema';
import { clearHistory, exportArchive, lastPlace, listChapterMarks, listHistory, readingStats, setChapterMark } from '@/lib/library';
import { saveProgress, startReading } from '@/lib/progress';
import { canSeeImage, getChapterPage } from '@/lib/reading-page';
import { RIGHTS } from '@/lib/rights';
import { images } from '@/lib/db/schema';
import { addDays, addMinutes, OWNER, seedChapters, seedNovel, seedUser, T0, testDb } from '../helpers/db';

let db: Db;
let reader: ReturnType<typeof seedUser>;
let novel: number;
let ids: Map<number, number>;
beforeEach(() => {
  db = testDb();
  reader = seedUser(db);
  novel = seedNovel(db);
  ids = seedChapters(db, novel, [1, 2, 3]);
  db.update(chapters).set({ paragraphsSrc: ['Awal.', 'Gerbang **tua** itu tetap tertutup.', '* * *'] }).run();
});

test('penanda bab memuat kutipan dari paragraf yang ditandai', () => {
  expect(setChapterMark(db, reader, ids.get(2)!, true, 1, T0)).toBe(true);
  expect(listChapterMarks(db, reader)).toMatchObject([{ number: 2, novelTitle: 'Novel contoh', quote: '“Gerbang tua itu tetap tertutup.”' }]);
  expect(getChapterPage(db, reader, novel, 2, T0)!.marked).toBe(true);
  expect(getChapterPage(db, OWNER, novel, 2, T0)!.marked).toBe(false);
  expect(listChapterMarks(db, OWNER)).toEqual([]);
  setChapterMark(db, reader, ids.get(2)!, false, 0, T0);
  expect(listChapterMarks(db, reader)).toEqual([]);
  expect(setChapterMark(db, reader, 999, true, 0, T0)).toBeNull();
});

test('kutipan tidak bocor kalau izin isinya tidak ada', () => {
  setChapterMark(db, reader, ids.get(2)!, true, 1, T0);
  saveProgress(db, reader.id, ids.get(2)!, 1, T0);
  expect(lastPlace(db, reader, novel)).toEqual({ quote: '“Gerbang tua itu tetap tertutup.”', minutesLeft: 1 });
  db.update(novels).set({ rights: 'tautan_saja' }).run();
  expect(listChapterMarks(db, reader)[0]!.quote).toBeNull();
  expect(lastPlace(db, reader, novel)).toEqual({ quote: null, minutesLeft: null });
});

test('riwayat dikelompokkan menurut hari WIB dan bisa dihapus tanpa menghapus posisi', () => {
  startReading(db, reader.id, ids.get(1)!, T0);
  startReading(db, reader.id, ids.get(2)!, addDays(T0, 3));
  startReading(db, reader.id, ids.get(3)!, addDays(T0, 4));
  saveProgress(db, reader.id, ids.get(3)!, 1, addMinutes(addDays(T0, 4), 3));
  const now = addMinutes(addDays(T0, 4), 60);
  expect(listHistory(db, reader, now).groups.map((g) => [g.label, g.entries.map((e) => [e.number, e.minutes])])).toEqual([
    ['Hari ini', [[3, 3]]],
    ['Kemarin', [[2, 0]]],
    ['Tujuh hari terakhir', [[1, 0]]],
  ]);
  expect(readingStats(db, reader.id, now)).toEqual({ works: 1, chapters: 3, weekMinutes: 3, weekChapters: 3 });
  expect(clearHistory(db, reader.id)).toBe(3);
  expect(listHistory(db, reader, now).groups).toEqual([]);
  expect(getChapterPage(db, reader, novel, 3, now)!.paragraph).toBe(1);
});

test('arsip berisi catatan sendiri tanpa isi karya', () => {
  saveProgress(db, reader.id, ids.get(2)!, 1, T0);
  setChapterMark(db, reader, ids.get(2)!, true, 1, T0);
  const archive = exportArchive(db, { ...reader, username: 'dewi', displayName: 'Dewi', email: null }, T0);
  expect(archive).toMatchObject({
    posisi: [{ judul: 'Novel contoh', bab: 2, posisi: 1, dibaca: '2026-12-23T05:00:00Z' }],
    penandaBab: [{ bab: 2 }],
    riwayat: [{ tanggal: '2026-12-23' }],
  });
  expect(JSON.stringify(archive)).not.toContain('Gerbang');
});

test.each(Object.entries(RIGHTS))('izin %s menentukan apakah isi dan gambar terlihat oleh pembaca', (rights, { content }) => {
  db.update(novels).set({ rights: rights as Rights }).where(eq(novels.id, novel)).run();
  const hash = 'a'.repeat(64);
  db.insert(images).values({ hash, width: 1, height: 1, bytes: 1, createdAt: 1 }).run();
  db.$client.prepare('insert into chapter_pages (chapter_id, position, image_id) values (?, 0, 1)').run(ids.get(1)!);
  const page = getChapterPage(db, reader, novel, 1, T0)!;
  expect(page.source !== null).toBe(content);
  expect(page.pages).toHaveLength(content ? 1 : 0);
  expect(page.status.state).toBe(content ? 'asli' : 'terkunci');
  expect(canSeeImage(db, reader, hash)).toBe(content);
  expect(canSeeImage(db, OWNER, hash)).toBe(true);
  expect(getChapterPage(db, OWNER, novel, 1, T0)!.source).not.toBeNull();
});
