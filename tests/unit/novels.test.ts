import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import { explore, getWork, listLibrary, searchWorks, usedGenres } from '@/lib/catalog';
import type { Db } from '@/lib/db/client';
import { chapters, novels } from '@/lib/db/schema';
import { complete } from '@/lib/jobs/queue';
import { openChapter } from '@/lib/jobs/reading';
import { setSaved } from '@/lib/library';
import { getNovelPage, listChapters, refreshNovel } from '@/lib/novels';
import { saveProgress, startReading } from '@/lib/progress';
import { setDeleted, setGenres, setPeople } from '@/lib/works';
import { addMinutes, OWNER, seedChapters, seedNovel, seedUser, T0, testDb } from '../helpers/db';

let db: Db;
let reader: ReturnType<typeof seedUser>;
beforeEach(() => {
  db = testDb();
  reader = seedUser(db);
});
const titles = (list: { title: string }[]) => list.map((w) => w.title);
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test('pustaka diurutkan dari yang terakhir dibaca, hanya berisi milik sendiri', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((slug) => seedNovel(db, slug)) as [number, number, number];
  seedNovel(db, 'd');
  const ids = [a, b].map((novel) => seedChapters(db, novel, [3, 4]));
  startReading(db, reader.id, ids[0]!.get(4)!, T0);
  startReading(db, reader.id, ids[1]!.get(3)!, addMinutes(T0, 1));
  seedChapters(db, c, [5, 6]);
  setSaved(db, reader, c, true, T0);
  expect(listLibrary(db, reader)).toMatchObject([
    { id: b, started: true, total: 2, current: { number: 3 } },
    { id: a, started: true, current: { number: 4 } },
    { id: c, started: false, saved: true, current: { number: 5 } },
  ]);
  expect(listLibrary(db, OWNER)).toEqual([]);
});

test('persentase baca mengikuti bab dan posisi, dan 100% hanya kalau bab terakhir selesai', () => {
  const novel = seedNovel(db);
  const ids = seedChapters(db, novel, [1, 2, 3, 4]);
  db.update(chapters).set({ paragraphsSrc: ['a', 'b', 'c', 'd'] }).run();
  const percent = () => getWork(db, reader, novel)!;
  startReading(db, reader.id, ids.get(1)!, T0);
  expect(percent()).toMatchObject({ percent: 0, completed: false });
  saveProgress(db, reader.id, ids.get(3)!, 2, T0);
  expect(percent().percent).toBe(63);
  saveProgress(db, reader.id, ids.get(4)!, 3, T0);
  expect(percent()).toMatchObject({ percent: 94, completed: false });
  saveProgress(db, reader.id, ids.get(4)!, 3, T0, true);
  expect(percent()).toMatchObject({ percent: 100, completed: true });
});

test('daftar bab: status, 100 bab per halaman, dibuka di halaman bacaan terakhir', () => {
  const novel = seedNovel(db);
  const ids = seedChapters(db, novel, range(150));
  openChapter(db, ids.get(120)!);
  db.update(chapters)
    .set({ paragraphsId: ['x'], titleId: 'Judul Indonesia', translationState: 'tinjau' })
    .where(eq(chapters.id, ids.get(120)!))
    .run();
  db.update(chapters).set({ translateError: 'gagal' }).where(eq(chapters.id, ids.get(130)!)).run();
  startReading(db, OWNER.id, ids.get(120)!, T0);
  startReading(db, reader.id, ids.get(120)!, T0);
  const list = (viewer: typeof OWNER | typeof reader, options = {}) =>
    listChapters(db, viewer, getNovelPage(db, viewer, novel)!, options);

  const page = list(OWNER);
  expect(page).toMatchObject({ page: 2, pages: 2 });
  expect(page.chapters).toHaveLength(50);
  const state = (n: number) => page.chapters.find((c) => c.number === n);
  expect(state(120)).toMatchObject({ state: 'diterjemahkan', title: 'Judul Indonesia', reading: 'sekarang', review: true });
  expect(state(121)).toMatchObject({ state: 'antre', title: 'Chapter 121', reading: 'belum' });
  expect(state(119)).toMatchObject({ reading: 'selesai' });
  expect(state(130)).toMatchObject({ state: 'gagal' });
  expect(state(140)).toMatchObject({ state: 'belum_diambil' });
  expect(list(OWNER, { wanted: 1 }).chapters[0]).toMatchObject({ number: 1 });
  expect(list(OWNER, { wanted: 99 }).page).toBe(2);
  expect(list(OWNER, { newest: true, wanted: 1 }).chapters[0]).toMatchObject({ number: 150 });
  expect(list(OWNER, { around: 120 }).chapters.map((c) => c.number)).toEqual([120, 121, 119]);

  // Terjemahan yang belum ditinjau tidak terlihat oleh pembaca, termasuk judulnya.
  expect(list(reader).chapters.find((c) => c.number === 120)).toMatchObject({ state: 'asli', title: 'Chapter 120' });
  expect(getNovelPage(db, OWNER, 999)).toBeNull();
});

test('keterangan memuat berakhir setelah daftar bab selesai diambil', () => {
  const id = seedNovel(db);
  refreshNovel(db, id);
  expect(getNovelPage(db, OWNER, id)!.loading).toBe(true);
  complete(db, 1);
  expect(getNovelPage(db, OWNER, id)!.loading).toBe(false);
});

test('draf dan karya terhapus tidak terlihat oleh pembaca', () => {
  const draft = seedNovel(db, 'draf', { visibility: 'draf' });
  const gone = seedNovel(db, 'hapus');
  setDeleted(db, gone, true, T0);
  expect(getWork(db, reader, draft)).toBeNull();
  expect(getWork(db, OWNER, draft)).not.toBeNull();
  for (const viewer of [reader, OWNER]) expect(getWork(db, viewer, gone)).toBeNull();
  expect(setSaved(db, reader, draft, true, T0)).toBeNull();
  setDeleted(db, gone, false, T0);
  expect(getWork(db, reader, gone)).not.toBeNull();
});

test('pencarian: judul, judul lain, penulis, dan karakter khusus', () => {
  const a = seedNovel(db, 'a', { title: 'Menara 100% Sunyi', titleOriginal: '고요한 탑', synopsis: 'Tentang laut.' });
  const b = seedNovel(db, 'b', { title: 'Laut Kaca', status: 'tamat', kind: 'komik' });
  setPeople(db, a, 'penulis', ['Ratna Ayu']);
  setGenres(db, b, ['Fantasi', 'Misteri']);
  const find = (q: string, extra = {}) => titles(searchWorks(db, reader, { q, ...extra }).items);
  expect(find('laut')).toEqual(['Laut Kaca', 'Menara 100% Sunyi']);
  expect(find('고요한')).toEqual(['Menara 100% Sunyi']);
  expect(find('ratna menara')).toEqual(['Menara 100% Sunyi']);
  expect(find('100%')).toEqual(['Menara 100% Sunyi']);
  expect(find('%')).toEqual(['Menara 100% Sunyi']);
  expect(find("' or 1=1 --")).toEqual([]);
  expect(find('', { status: 'tamat' })).toEqual(['Laut Kaca']);
  expect(find('', { kind: 'novel' })).toEqual(['Menara 100% Sunyi']);
  expect(find('', { genre: 'fantasi' })).toEqual(['Laut Kaca']);
  expect(find('', { library: true })).toEqual([]);
  expect(usedGenres(db, reader)).toEqual([
    { slug: 'fantasi', name: 'Fantasi', count: 1 },
    { slug: 'misteri', name: 'Misteri', count: 1 },
  ]);
});

test('hasil pencarian dibagi per halaman', () => {
  for (const n of range(30)) seedNovel(db, `n${n}`);
  expect(searchWorks(db, reader, { sort: 'judul' })).toMatchObject({ total: 30, page: 1, pages: 2, items: { length: 24 } });
  expect(searchWorks(db, reader, { sort: 'judul', page: 2 }).items).toHaveLength(6);
  expect(searchWorks(db, reader, { page: 99 }).page).toBe(2);
});

test('jelajah: populer dari pembaca sungguhan, rekomendasi dari genre pustaka', () => {
  const [liked, similar, other] = ['disukai', 'mirip', 'lain'].map((slug) => seedNovel(db, slug)) as [number, number, number];
  setGenres(db, liked, ['Fantasi']);
  setGenres(db, similar, ['Fantasi']);
  setGenres(db, other, ['Romansa']);
  setSaved(db, reader, liked, true, T0);
  const page = explore(db, reader);
  expect(page.popular.map((w) => [w.id, w.readers])).toEqual([[liked, 1]]);
  expect(page.recommended.map((w) => w.id)).toEqual([similar, other]);
  expect(page.added.map((w) => w.id)).toEqual([other, similar, liked]);
  expect(page.spotlight).not.toBeNull();
  db.update(novels).set({ featuredAt: 1 }).where(eq(novels.id, other)).run();
  expect(explore(db, reader).spotlight!.id).toBe(other);
});
