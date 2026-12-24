import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import { getNovelPage } from '@/lib/novels';
import type { Db } from '@/lib/db/client';
import { chapters, contentSources, jobs, novels } from '@/lib/db/schema';
import {
  approveImport,
  fillMetadata,
  getImport,
  listLogs,
  rejectImport,
  retryImport,
  startUpload,
  stepUpload,
  submitImports,
} from '@/lib/imports';
import { queueBacklog } from '@/lib/jobs/backlog';
import { SourceNotFoundError } from '@/lib/sources/hangulplanet/client';
import { setDeleted } from '@/lib/works';
import { createWorker } from '@/worker/worker';
import { OWNER, SECRET, seedNovel, T0, testDb } from '../helpers/db';
import { listPage } from '../helpers/fixtures';

const URL_A = 'https://hangulplanet.com/novel/novel-a';
let db: Db;
let pages: Record<string, string>;
let fetched: string[];
let worker: ReturnType<typeof createWorker>;
beforeEach(() => {
  db = testDb();
  pages = {};
  fetched = [];
  worker = createWorker({
    db,
    secret: SECRET,
    now: () => T0,
    source: {
      get: async (url) => {
        fetched.push(url);
        const page = pages[url];
        if (!page) throw new SourceNotFoundError('Halaman tidak ditemukan.');
        return page;
      },
    },
  });
});
const submit = (text: string) => submitImports(db, text, OWNER.id, T0);
const page = (numbers: number[], total = 1) => listPage(numbers, total).replaceAll('/novel/contoh', '/novel/novel-a');

test('beberapa tautan sekaligus: yang asing ditolak, yang sama tidak digandakan', () => {
  const known = seedNovel(db, 'sudah-ada');
  const gone = seedNovel(db, 'terhapus');
  setDeleted(db, gone, true, T0);
  const results = submit(`${URL_A}\n${URL_A}/chapter-3  https://hangulplanet.com/novel/sudah-ada
    https://hangulplanet.com/novel/terhapus https://situs-lain.com/novel/x http://127.0.0.1/novel/x bukan-tautan`);
  expect(results.map((r) => r.outcome)).toEqual(['antre', 'duplikat', 'duplikat', 'duplikat', 'ditolak', 'ditolak', 'ditolak']);
  expect(results[2]!.novelId).toBe(known);
  expect(results[3]!.message).toContain('Sampah');
  expect(db.select().from(jobs).all()).toHaveLength(1);
});

test('sumber yang dimatikan tidak menerima impor', () => {
  db.update(contentSources).set({ enabled: false }).where(eq(contentSources.slug, 'hangulplanet')).run();
  expect(submit(URL_A)[0]!.outcome).toBe('ditolak');
});

test('impor berhenti di tahap tinjauan, lalu disetujui sebagai metadata dan tautan saja', async () => {
  pages = { [URL_A]: page([3, 4], 2), [`${URL_A}?cpage=2`]: page([1, 2], 2) };
  const id = submit(URL_A)[0]!.importId!;
  expect(getImport(db, id)).toMatchObject({ status: 'antre', label: 'Novel a' });
  await worker.processNext('source');
  expect(getImport(db, id)).toMatchObject({ status: 'tinjau', label: 'Novel Contoh', done: 2, total: 2, attempts: 1 });
  expect(db.select().from(novels).all()).toEqual([]);

  const result = approveImport(db, id, OWNER.id, true, T0) as { novelId: number };
  expect(getImport(db, id)).toMatchObject({ status: 'selesai', novelId: result.novelId, reviewedBy: OWNER.id });
  expect(getNovelPage(db, OWNER, result.novelId)).toMatchObject({
    title: 'Novel Contoh',
    total: 4,
    saved: true,
    source: { name: 'HangulPlanet', url: URL_A },
    readable: true,
  });
  expect(db.select().from(novels).get()).toMatchObject({ rights: 'belum_diverifikasi', allowTranslation: false, externalId: 'novel-a' });
  expect(db.select().from(chapters).all().every((c) => c.url !== null && c.paragraphsSrc === null)).toBe(true);
  // Hanya halaman daftar yang dibaca, tidak satu pun halaman bab.
  expect(fetched).toEqual([URL_A, `${URL_A}?cpage=2`]);
  expect(listLogs(db, id).map((l) => l.level)).toEqual(['info', 'info', 'info', 'info']);
  expect(submit(URL_A)[0]).toMatchObject({ outcome: 'duplikat', novelId: result.novelId });
  expect(approveImport(db, id, OWNER.id, true, T0)).toHaveProperty('error');
});

test('impor yang disetujui sebagai bacaan pribadi langsung diambil otomatis', async () => {
  pages = { [URL_A]: page([1, 2]) };
  const id = submit(URL_A)[0]!.importId!;
  await worker.processNext('source');
  expect(queueBacklog(db, 'source', T0)).toBe(false);
  approveImport(db, id, OWNER.id, true, T0, 'bacaan_pribadi');
  expect(db.select().from(novels).get()).toMatchObject({ rights: 'bacaan_pribadi' });
  expect(queueBacklog(db, 'source', T0)).toBe(true);
});

test('impor yang gagal dicatat dan bisa diulang', async () => {
  const id = submit(URL_A)[0]!.importId!;
  await worker.processNext('source');
  expect(getImport(db, id)).toMatchObject({ status: 'gagal', error: 'Halaman tidak ditemukan.' });
  pages = { [URL_A]: page([1]) };
  expect(retryImport(db, id, T0)).toEqual({ ok: true });
  await worker.processNext('source');
  expect(getImport(db, id)).toMatchObject({ status: 'tinjau', attempts: 2, error: null });
  expect(rejectImport(db, id, OWNER.id, T0)).toEqual({ ok: true });
  expect(retryImport(db, id, T0)).toEqual({ ok: true });
});

test('metadata baru hanya mengisi yang kosong', () => {
  const id = seedNovel(db, 'x', { synopsis: 'Suntingan admin.' });
  const info = { title: 'Lain', titleAlt: 'Alt', titleOriginal: '원제', synopsis: 'Dari sumber.', authors: ['A'], artists: [], genres: ['Fantasy'], tags: [], status: 'tamat' as const };
  fillMetadata(db, id, info);
  fillMetadata(db, id, { ...info, titleAlt: 'Alt 2', authors: ['B'], genres: ['Drama'] });
  expect(getNovelPage(db, OWNER, id)).toMatchObject({
    title: 'Novel x',
    synopsis: 'Suntingan admin.',
    titleAlt: 'Alt',
    status: 'tamat',
    authors: ['A'],
    genres: ['Fantasy'],
  });
});

test('unggahan: kemajuan dihitung dan galat satu berkas tidak menghentikan yang lain', () => {
  const novelId = seedNovel(db);
  const id = startUpload(db, { kind: 'gambar', label: 'Bab 1', total: 2, novelId, chapterId: null }, OWNER.id, T0);
  stepUpload(db, id, T0, 'dua.png: Berkas ini tidak bisa dibaca sebagai gambar.');
  expect(getImport(db, id)).toMatchObject({ status: 'berjalan', done: 1 });
  stepUpload(db, id, T0);
  expect(getImport(db, id)).toMatchObject({ status: 'gagal', done: 2 });
  stepUpload(db, id, T0);
  expect(getImport(db, id)!.done).toBe(2);
});
