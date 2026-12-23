import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { getWork } from '@/lib/catalog';
import type { Db } from '@/lib/db/client';
import { chapters, images } from '@/lib/db/schema';
import { fromParagraphs, readFileName, toParagraphs } from '@/lib/manuscript';
import { getNovelPage } from '@/lib/novels';
import { ImageError, readImage, removeUnused, storeImage } from '@/lib/media';
import { saveProgress, startReading } from '@/lib/progress';
import { getChapterPage } from '@/lib/reading-page';
import {
  addPage,
  arrangePages,
  getEditableWork,
  listAdminWorks,
  listPages,
  listTerms,
  parseWork,
  renameTerm,
  saveChapter,
  saveWork,
  setChapterVisibility,
  setWorkVisibility,
  type WorkInput,
} from '@/lib/works';
import { OWNER, seedNovel, seedUser, T0, testDb } from '../helpers/db';

let db: Db;
let dir: string;
beforeEach(() => {
  db = testDb();
  dir = mkdtempSync(path.join(tmpdir(), 'novel-media-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const FIELDS = {
  kind: 'novel', title: 'Karya Sendiri', titleAlt: '', titleOriginal: '', synopsis: 'Isi.', authors: 'Ratna, Budi', artists: '', publisher: '',
  genres: 'Fantasi, fantasi, Misteri', tags: '', language: 'id', status: 'berjalan', releaseYear: '2026', hue: '', sourceUrl: '',
  rights: 'milik_sendiri', rightsNote: 'Naskah sendiri.', license: '', cover: '',
};
const parse = (patch: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...FIELDS, ...patch })) form.set(key, value);
  return parseWork(form);
};
const create = (patch: Record<string, string> = {}) =>
  (saveWork(db, null, (parse(patch) as { input: WorkInput }).input, OWNER.id, T0) as { id: number }).id;
const png = (width = 300, height = 400, color = '#336699') =>
  sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer();
const store = (data: Buffer) => storeImage(db, dir, data, { userId: OWNER.id, origin: 'uji', license: '' }, T0);

test('karya baru menjadi draf, lalu terlihat setelah diterbitkan', () => {
  const id = create();
  const reader = seedUser(db);
  expect(getWork(db, reader, id)).toBeNull();
  setWorkVisibility(db, id, 'terbit', T0);
  expect(getNovelPage(db, reader, id)).toMatchObject({ title: 'Karya Sendiri', authors: ['Budi', 'Ratna'], readable: true, releaseYear: 2026 });
  expect(listTerms(db, 'genre').map((g) => [g.name, g.used])).toEqual([['Fantasi', 1], ['Misteri', 1]]);
  expect(getEditableWork(db, id)).toMatchObject({ genres: 'Fantasi, Misteri', authors: 'Budi, Ratna', releaseYear: '2026' });
});

test.each([
  [{ title: ' ' }, 'title'],
  [{ rights: 'berizin', rightsNote: '' }, 'rightsNote'],
  [{ rights: 'tautan_saja', allowTranslation: 'on' }, 'allowTranslation'],
  [{ sourceUrl: 'javascript:alert(1)' }, 'sourceUrl'],
  [{ releaseYear: '20x6' }, 'releaseYear'],
  [{ language: 'xx' }, 'language'],
])('isian karya %o ditolak di kolom %s', (patch, field) => expect((parse(patch) as { errors: object }).errors).toHaveProperty(field));

test('naskah: paragraf, penanda, dan karakter kendali', () => {
  expect(toParagraphs('\uFEFFSatu\r\nbaris dua\r\n\r\n  Dua *asli*  \n\n\n\u0000Tiga')).toEqual(['Satu\nbaris dua', 'Dua \\*asli\\*', 'Tiga']);
  expect(toParagraphs('Satu\nDua')).toEqual(['Satu', 'Dua']);
  expect(toParagraphs('  ')).toEqual([]);
  expect(fromParagraphs(toParagraphs('A *b*\n\nC'))).toBe('A *b*\n\nC');
});

test.each([
  ['012 - Gerbang.txt', 12, 'Gerbang'],
  ['Bab 7_Menara Tua.md', 7, 'Menara Tua'],
  ['chapter-3.txt', 3, ''],
  ['Prolog.txt', null, 'Prolog'],
  ['../../etc/5.txt', 5, ''],
])('nama berkas %s dibaca sebagai bab', (name, number, title) => expect(readFileName(name)).toEqual({ number, title }));

test('bab novel: disimpan sebagai draf, nomor ganda ditolak, teks tanpa izin ditolak', () => {
  const id = create();
  const saved = saveChapter(db, id, null, { number: '1', title: '', text: 'Satu.\n\nDua.' }, T0) as { id: number };
  expect(db.select().from(chapters).get()).toMatchObject({ titleSrc: 'Bab 1', paragraphsSrc: ['Satu.', 'Dua.'], visibility: 'draf' });
  expect(saveChapter(db, id, null, { number: '1', title: '', text: 'x' }, T0)).toHaveProperty('errors.number');
  expect(saveChapter(db, id, null, { number: 'x', title: '', text: 'x' }, T0)).toHaveProperty('errors.number');
  expect(saveChapter(db, id, saved.id, { number: '2', title: 'Baru', text: 'Satu.' }, T0)).toEqual({ id: saved.id });
  const locked = seedNovel(db, 'kunci', { rights: 'belum_diverifikasi' });
  expect(saveChapter(db, locked, null, { number: '1', title: '', text: 'x' }, T0)).toHaveProperty('errors.text');
  const empty = saveChapter(db, id, null, { number: '9', title: '', text: '' }, T0) as { id: number };
  expect(setChapterVisibility(db, [saved.id, empty.id, 999], 'terbit', T0)).toEqual({ changed: 1, empty: 1 });
});

test('gambar disimpan sekali, ditulis ulang tanpa metadata, dan dikirim dalam ukuran kecil', async () => {
  const data = await sharp(await png(1200, 1800)).withExif({ IFD0: { Copyright: 'RAHASIA-LOKASI' } }).jpeg().toBuffer();
  expect(data.includes('RAHASIA-LOKASI')).toBe(true);
  const image = await store(data);
  expect(await store(data)).toEqual(image);
  expect(db.select().from(images).all()).toHaveLength(1);
  const small = (await readImage(dir, image.hash, 320))!;
  expect(await sharp(small).metadata()).toMatchObject({ format: 'webp', width: 320, height: 480 });
  const large = (await readImage(dir, image.hash, 1600))!;
  expect(await sharp(large).metadata()).toMatchObject({ width: 1200, height: 1800 });
  expect(large.includes('RAHASIA-LOKASI')).toBe(false);
  expect(readdirSync(path.join(dir, 'media', image.hash.slice(0, 2), image.hash)).sort()).toEqual(['320.webp', 'asli.webp']);
  expect(await readImage(dir, image.hash, 321)).toBeNull();
  expect(await readImage(dir, '../../novel.db', 320)).toBeNull();
});

test('berkas berbahaya atau rusak ditolak', async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><script>alert(1)</script></svg>');
  const html = Buffer.from('<html><script>alert(1)</script></html>');
  const cut = (await png()).subarray(0, 60);
  for (const bad of [svg, html, cut, Buffer.alloc(0), await png(8, 8)]) await expect(store(bad)).rejects.toThrow(ImageError);
  expect(db.select().from(images).all()).toEqual([]);
});

test('halaman komik: urutan, gambar ganda, susun ulang, dan pembersihan gambar', async () => {
  const id = create({ kind: 'komik' });
  const chapter = (saveChapter(db, id, null, { number: '1', title: 'Awal' }, T0) as { id: number }).id;
  const [a, b, c] = [await store(await png(300, 400, '#111111')), await store(await png(300, 500, '#222222')), await store(await png(300, 600, '#333333'))];
  for (const image of [a!, b!, b!, c!]) expect(addPage(db, chapter, image.id)).toEqual({ ok: true });
  expect(listPages(db, chapter).map((p) => p.height)).toEqual([400, 500, 600]);
  const [first, , third] = listPages(db, chapter);
  arrangePages(db, chapter, [third!.id, first!.id, 999]);
  expect(getChapterPage(db, OWNER, id, 1, T0)!.pages.map((p) => p.height)).toEqual([600, 400]);
  expect(await removeUnused(db, dir, new Date())).toBe(1);
  expect(db.select().from(images).all().map((i) => i.id)).toEqual([a!.id, c!.id]);
  expect(await readImage(dir, b!.hash, 320)).toBeNull();

  const novel = create();
  const text = (saveChapter(db, novel, null, { number: '1', title: '' }, T0) as { id: number }).id;
  expect(addPage(db, text, a!.id)).toHaveProperty('error');
});

test('posisi baca komik disimpan per halaman, dan bab bergambar bisa diterbitkan', async () => {
  const id = create({ kind: 'komik' });
  const empty = (saveChapter(db, id, null, { number: '1', title: '' }, T0) as { id: number }).id;
  const filled = (saveChapter(db, id, null, { number: '2', title: '' }, T0) as { id: number }).id;
  for (const color of ['#111111', '#222222', '#333333']) addPage(db, filled, (await store(await png(300, 400, color))).id);
  expect(setChapterVisibility(db, [empty, filled], 'terbit', T0)).toEqual({ changed: 1, empty: 1 });

  startReading(db, OWNER.id, filled, T0);
  expect(saveProgress(db, OWNER.id, filled, 2, T0)).toBe(true);
  expect(getChapterPage(db, OWNER, id, 2, T0)!.paragraph).toBe(2);
  expect(saveProgress(db, OWNER.id, filled, 3, T0)).toBe(false);
  expect(saveProgress(db, OWNER.id, empty, 0, T0)).toBe(false);
});

test('mengganti nama genre menjadi nama yang sudah ada menggabungkan keduanya', () => {
  const [a] = [create({ genres: 'Aksi' }), create({ genres: 'Action, Aksi' }), create({ genres: 'Action' })];
  const [action, aksi] = listTerms(db, 'genre');
  expect([action!.name, aksi!.name]).toEqual(['Action', 'Aksi']);
  expect(renameTerm(db, 'genre', action!.id, 'Aksi')).toEqual({ ok: true });
  expect(listTerms(db, 'genre').map((g) => [g.name, g.used])).toEqual([['Aksi', 3]]);
  expect(getEditableWork(db, a!)!.genres).toBe('Aksi');
});

test('daftar karya admin: saring dan cari', () => {
  create({ title: 'Satu' });
  create({ title: 'Dua', kind: 'komik' });
  seedNovel(db, 'x', { rights: 'belum_diverifikasi' });
  const titles = (options: Parameters<typeof listAdminWorks>[1]) => listAdminWorks(db, options).items.map((w) => w.title);
  expect(titles({ filter: 'komik' })).toEqual(['Dua']);
  expect(titles({ filter: 'izin' })).toEqual(['Novel x']);
  expect(titles({ q: 'sat' })).toEqual(['Satu']);
  expect(titles({ filter: 'sampah' })).toEqual([]);
});
