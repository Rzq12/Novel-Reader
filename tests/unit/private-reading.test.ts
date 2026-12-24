import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapterPages, chapters, images, jobs, novels } from '@/lib/db/schema';
import { adminCounts } from '@/lib/imports';
import { openChapter } from '@/lib/jobs/reading';
import { lastPlace, listChapterMarks, setChapterMark } from '@/lib/library';
import { chapterOptions, getNovelPage, listChapters } from '@/lib/novels';
import { saveProgress } from '@/lib/progress';
import { canSeeImage, getChapterPage, getReadingStatus } from '@/lib/reading-page';
import { addTranslation, listReviews, publishTranslation, requestAll } from '@/lib/translations';
import { getEditableWork, listAdminWorks, parseWork } from '@/lib/works';
import { OWNER, seedChapters, seedNovel, seedUser, T0, testDb } from '../helpers/db';

const PRIVATE = { rights: 'bacaan_pribadi', allowTranslation: false } as const;
let db: Db;
let novel: number;
let ids: Map<number, number>;
let reader: ReturnType<typeof seedUser>;
const id = (n: number) => ids.get(n)!;
const translate = (n: number) =>
  addTranslation(db, id(n), { title: 'Gerbang', paragraphs: ['Teks bab.'], provider: 'ai.contoh', model: 'm' }, T0);
const page = (viewer: typeof OWNER | typeof reader, n = 1) => getChapterPage(db, viewer, novel, n, T0)!;
const rows = (viewer: typeof OWNER | typeof reader) => listChapters(db, viewer, getNovelPage(db, viewer, novel)!).chapters;

beforeEach(() => {
  db = testDb();
  reader = seedUser(db);
  novel = seedNovel(db, 'contoh', PRIVATE);
  ids = seedChapters(db, novel, [1, 2, 3]);
  db.update(chapters).set({ paragraphsSrc: null }).where(eq(chapters.id, id(2))).run();
});

test('bacaan pribadi: bab yang dibuka admin dan bab berikutnya diambil dan diterjemahkan', () => {
  openChapter(db, id(1));
  expect(db.select({ type: jobs.type, target: jobs.targetId }).from(jobs).all()).toEqual([
    { type: 'translate_chapter', target: id(1) },
    { type: 'fetch_chapter', target: id(2) },
    { type: 'translate_chapter', target: id(2) },
    { type: 'translate_chapter', target: id(3) },
  ]);
  expect(requestAll(db, novel)).toEqual({ queued: 2 });
  translate(1);
  db.update(chapters).set({ fetchError: 'Terkunci.' }).where(eq(chapters.id, id(2))).run();
  expect(getEditableWork(db, novel)).toMatchObject({ translatable: true, reviewed: false, chapters: 3, translated: 1, failed: 1 });
});

test('bacaan pribadi: pembaca lain tidak melihat teks, terjemahan, kutipan, maupun gambarnya', () => {
  publishTranslation(db, translate(1), OWNER.id, T0);
  const { id: imageId } = db.insert(images).values({ hash: 'a'.repeat(64), width: 9, height: 9, bytes: 9, createdAt: 0 }).returning().get();
  db.insert(chapterPages).values({ chapterId: id(3), imageId, position: 0 }).run();
  setChapterMark(db, reader, id(1), true, 0, T0);
  saveProgress(db, reader.id, id(1), 0, T0);

  expect(page(reader)).toMatchObject({ source: null, translation: null, titleId: null, minutes: null, untranslated: null, status: { state: 'terkunci', hasSource: false } });
  expect(page(reader, 3).pages).toEqual([]);
  expect(getReadingStatus(db, reader, id(1), T0)!.state).toBe('terkunci');
  expect(getNovelPage(db, reader, novel)!.readable).toBe(false);
  expect(rows(reader).map((c) => [c.state, c.minutes])).toEqual([['terkunci', null], ['terkunci', null], ['terkunci', null]]);
  expect(rows(reader).map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  expect(getNovelPage(db, reader, novel)!.current!.title).toBe('Chapter 1');
  expect(chapterOptions(db, reader, novel)[0]!.title).toBe('Chapter 1');
  expect(listChapterMarks(db, reader)[0]).toMatchObject({ quote: null, title: 'Chapter 1' });
  expect(lastPlace(db, reader, novel)).toEqual({ quote: null, minutesLeft: null });
  expect(canSeeImage(db, reader, 'a'.repeat(64))).toBe(false);

  expect(page(OWNER)).toMatchObject({ translation: ['Teks bab.'], titleId: 'Gerbang', status: { state: 'diterjemahkan' } });
  expect(canSeeImage(db, OWNER, 'a'.repeat(64))).toBe(true);
});

test('bacaan pribadi tidak meminta tinjauan, tetapi tetap perlu ditinjau kalau nanti dibuka untuk pembaca', () => {
  translate(1);
  const reviews = () => ({
    page: page(OWNER).review !== null,
    row: rows(OWNER)[0]!.review,
    list: listReviews(db).length,
    count: adminCounts(db).reviews,
    waiting: listAdminWorks(db).items[0]!.waiting,
  });
  expect(page(OWNER).translation).toEqual(['Teks bab.']);
  expect(reviews()).toEqual({ page: false, row: false, list: 0, count: 0, waiting: 0 });

  db.update(novels).set({ rights: 'belum_diverifikasi' }).run();
  expect(reviews()).toEqual({ page: false, row: false, list: 0, count: 0, waiting: 0 });

  db.update(novels).set({ rights: 'berizin', allowTranslation: true }).run();
  expect(reviews()).toEqual({ page: true, row: true, list: 1, count: 1, waiting: 1 });
  expect(page(reader)).toMatchObject({ translation: null, titleId: null, status: { state: 'asli' } });
});

test('bacaan pribadi tidak butuh catatan dasar izin', () => {
  const form = new FormData();
  const fields = {
    kind: 'novel', title: 'Contoh', titleAlt: '', titleOriginal: '', synopsis: '', authors: '', artists: '', publisher: '', genres: '', tags: '',
    language: 'en', status: '', releaseYear: '', hue: '', sourceUrl: '', rights: 'bacaan_pribadi', rightsNote: '', license: '', cover: '',
  };
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  expect(parseWork(form)).toMatchObject({ input: { rights: 'bacaan_pribadi', rightsNote: '', allowTranslation: false } });
});

test('admin diberi tahu kenapa bab tidak diambil atau diterjemahkan', () => {
  const reason = (patch: Partial<typeof novels.$inferInsert>, viewer: typeof OWNER | typeof reader = OWNER, n = 1) => {
    db.update(novels).set({ rights: 'berizin', allowTranslation: true, language: 'en', ...patch }).run();
    return page(viewer, n).untranslated;
  };
  expect(reason({ rights: 'belum_diverifikasi' })).toBe('Izin karya ini belum diperiksa.');
  expect(reason({ rights: 'belum_diverifikasi' }, OWNER, 2)).toBe('Izin karya ini belum diperiksa.');
  expect(reason({ rights: 'tautan_saja' })).toBe('Karya ini berstatus tautan saja.');
  // Sengaja tidak dicentang, jadi tidak diingatkan di setiap bab.
  expect(reason({ allowTranslation: false })).toBeNull();
  expect(reason({ rights: 'belum_diverifikasi' }, reader)).toBeNull();
  expect(reason({})).toBeNull();
  expect(reason(PRIVATE)).toBeNull();
  expect(reason({ language: 'id', allowTranslation: false })).toBeNull();
  translate(1);
  expect(reason({ rights: 'belum_diverifikasi' })).toBeNull();
});
