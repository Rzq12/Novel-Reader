import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, glossaryTerms, jobs, novels, translations } from '@/lib/db/schema';
import { getLane, resumeLane } from '@/lib/jobs/lanes';
import { enqueue } from '@/lib/jobs/queue';
import { usedToday } from '@/lib/jobs/quota';
import { chapterState, openChapter } from '@/lib/jobs/reading';
import { saveSettings } from '@/lib/settings';
import { SourceNotFoundError, SourceTransientError } from '@/lib/sources/hangulplanet/client';
import { stopLane } from '@/lib/jobs/lanes';
import { nextWibMidnight } from '@/lib/time';
import { SourceBlockedError } from '@/lib/sources/hangulplanet/client';
import { createWorker } from '@/worker/worker';
import { SECRET, seedChapters, seedNovel, T0, testDb } from '../helpers/db';
import { goodAnswer, startFakeAi, type FakeReply, type FakeRequest } from '../helpers/fake-ai';
import { CHAPTER_LOCKED, CHAPTER_MIXED, listPage } from '../helpers/fixtures';

const NOVEL = 'https://hangulplanet.com/novel/contoh';
let db: Db;
let novelId: number;
let ids: Map<number, number>;
let clock: number;
let pages: Record<string, string | Error>;
let fetched: string[];
let reply: (req: FakeRequest, i: number) => FakeReply;
let ai: Awaited<ReturnType<typeof startFakeAi>>;
let worker: ReturnType<typeof createWorker>;

const id = (n: number) => ids.get(n)!;
const chapter = (n: number) => db.select().from(chapters).where(eq(chapters.id, id(n))).get()!;
const job = (type: string) => db.select().from(jobs).all().find((j) => j.type === type)!;

beforeEach(async () => {
  db = testDb();
  novelId = seedNovel(db);
  clock = T0.getTime();
  pages = {};
  fetched = [];
  reply = (req) => ({ text: goodAnswer(req) });
  ai = await startFakeAi((req, i) => reply(req, i));
  saveSettings(db, SECRET, { baseUrl: ai.baseUrl, apiKey: 'k', mainModel: 'utama', windowSize: 1 });
  worker = createWorker({
    db,
    secret: SECRET,
    now: () => new Date(clock),
    source: {
      get: async (url) => {
        fetched.push(url);
        const page = pages[url] ?? new SourceNotFoundError('Halaman tidak ditemukan.');
        if (page instanceof SourceBlockedError) stopLane(db, 'source', page.message);
        if (page instanceof Error) throw page;
        return page;
      },
    },
  });
});
afterEach(() => ai.close());

test('daftar bab diambil dari semua halaman tanpa menimpa bab yang ada', async () => {
  ids = seedChapters(db, novelId, [1]);
  pages = { [NOVEL]: listPage([3, 4], 2), [`${NOVEL}?cpage=2`]: listPage([1, 2], 2) };
  enqueue(db, { type: 'refresh_novel', targetId: novelId, priority: 0 });
  expect(await worker.processNext('source')).toBe(true);
  expect(fetched).toEqual([NOVEL, `${NOVEL}?cpage=2`]);
  expect(db.select().from(chapters).all().map((c) => c.number).sort()).toEqual([1, 2, 3, 4]);
  expect(chapter(1)).toMatchObject({ titleSrc: 'Chapter 1', paragraphsSrc: ['Text of chapter 1.'] });
  expect(db.select().from(novels).get()).toMatchObject({ title: 'Novel contoh', synopsis: 'Sinopsis contoh.', lastCheckedAt: clock });
});

test('novel yang tidak ditemukan diberi keterangan', async () => {
  enqueue(db, { type: 'refresh_novel', targetId: novelId, priority: 0 });
  await worker.processNext('source');
  // Waktu periksanya dicatat juga, supaya pemeriksaan harian tidak mengulanginya terus.
  expect(db.select().from(novels).get()).toMatchObject({ notice: 'Halaman tidak ditemukan.', lastCheckedAt: clock });
  expect(job('refresh_novel').status).toBe('failed');
});

test('bab diambil lalu diterjemahkan', async () => {
  ids = seedChapters(db, novelId, [7], false);
  pages = { [`${NOVEL}/chapter-7`]: CHAPTER_MIXED };
  openChapter(db, id(7));
  expect(await worker.processNext('ai')).toBe(false);
  await worker.processNext('source');
  expect(chapter(7)).toMatchObject({ titleSrc: 'Judul Contoh (1)' });
  await worker.processNext('ai');
  expect(chapter(7)).toMatchObject({ titleId: 'Judul Terjemahan', model: 'utama', translatedAt: clock, translateError: null });
  expect(chapter(7).paragraphsId).toHaveLength(chapter(7).paragraphsSrc!.length);
  expect(chapterState(db, id(7))).toBe('diterjemahkan');
  expect(await worker.processNext('ai')).toBe(false);
});

test('bab terkunci: terjemahannya ikut dibatalkan', async () => {
  ids = seedChapters(db, novelId, [1], false);
  pages = { [`${NOVEL}/chapter-1`]: CHAPTER_LOCKED };
  openChapter(db, id(1));
  await worker.processNext('source');
  expect(chapter(1).fetchError).toContain('terkunci');
  expect(job('translate_chapter').status).toBe('failed');
  expect(chapterState(db, id(1))).toBe('gagal');
});

test('tanpa izin, isi bab tidak diambil dan tidak dikirim ke AI walau pekerjaannya terlanjur antre', async () => {
  const locked = seedNovel(db, 'terkunci', { rights: 'belum_diverifikasi', allowTranslation: false });
  ids = seedChapters(db, locked, [1, 2]);
  db.update(chapters).set({ paragraphsSrc: null }).where(eq(chapters.id, id(1))).run();
  openChapter(db, id(1));
  expect(db.select().from(jobs).all()).toEqual([]);
  enqueue(db, { type: 'fetch_chapter', targetId: id(1), priority: 0 });
  enqueue(db, { type: 'translate_chapter', targetId: id(2), priority: 0 });
  await worker.processNext('source');
  await worker.processNext('ai');
  expect(fetched).toEqual([]);
  expect(ai.requests).toEqual([]);
  expect(chapter(1).fetchError).toContain('Izin isi karya ini belum dicatat');
  expect(chapterState(db, id(1))).toBe('terkunci');
});

test('bacaan pribadi diambil dan diterjemahkan walau izin untuk pembaca tidak ada', async () => {
  const own = seedNovel(db, 'pribadi', { rights: 'bacaan_pribadi', allowTranslation: false });
  ids = seedChapters(db, own, [7], false);
  pages = { [`${NOVEL}/chapter-7`]: CHAPTER_MIXED };
  openChapter(db, id(7));
  await worker.processNext('source');
  await worker.processNext('ai');
  expect(chapter(7)).toMatchObject({ titleId: 'Judul Terjemahan', translationState: 'tinjau', fetchError: null, translateError: null });
});

test('terjemahan baru menunggu tinjauan, dan versinya dicatat', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  await worker.processNext('ai');
  expect(chapter(1).translationState).toBe('tinjau');
  expect(db.select().from(translations).all()).toMatchObject([
    { chapterId: id(1), version: 1, state: 'tinjau', model: 'utama', provider: new URL(ai.baseUrl).host, createdAt: clock },
  ]);
});

test('kuota habis: ditunda ke tengah malam WIB tanpa memanggil AI', async () => {
  ids = seedChapters(db, novelId, [1, 2]);
  saveSettings(db, SECRET, { dailyLimit: 1 });
  openChapter(db, id(1));
  await worker.processNext('ai');
  await worker.processNext('ai');
  expect(ai.requests).toHaveLength(1);
  expect(await worker.processNext('ai')).toBe(false);
  clock = nextWibMidnight(T0).getTime();
  await worker.processNext('ai');
  expect(chapterState(db, id(2))).toBe('diterjemahkan');
});

test('gangguan sementara menjeda jalur makin lama, dan kuota terpotong sekali', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  reply = () => ({ status: 503 });
  for (const seconds of [30, 120, 600, 1800, 1800]) {
    await worker.processNext('ai');
    expect(getLane(db, 'ai').pausedUntil - clock).toBe(seconds * 1000);
    expect(await worker.processNext('ai')).toBe(false);
    clock += seconds * 1000;
  }
  reply = (req) => ({ text: goodAnswer(req) });
  await worker.processNext('ai');
  expect(chapterState(db, id(1))).toBe('diterjemahkan');
  expect(usedToday(db, T0)).toBe(1);
  expect(getLane(db, 'ai')).toMatchObject({ pausedUntil: 0, notice: null });
});

test('bab yang selalu mengganggu server akhirnya dilewati, dan bab lain tetap diterjemahkan', async () => {
  ids = seedChapters(db, novelId, [1, 2]);
  openChapter(db, id(1));
  reply = (req) => (req.messages.at(-1)!.content.includes('Text of chapter 1.') ? { status: 503 } : { text: goodAnswer(req) });
  for (let i = 0; i < 8; i++) {
    await worker.processNext('ai');
    clock = Math.max(clock, getLane(db, 'ai').pausedUntil);
  }
  expect(chapter(1).translateError).toBe('Server AI sedang sibuk (503).');
  expect(chapterState(db, id(2))).toBe('diterjemahkan');
});

test('bab yang selalu gagal dimuat di sumber tidak menahan bab lain', async () => {
  ids = seedChapters(db, novelId, [1, 2], false);
  pages = { [`${NOVEL}/chapter-1`]: new SourceTransientError('HangulPlanet sedang bermasalah (500).'), [`${NOVEL}/chapter-2`]: CHAPTER_MIXED };
  openChapter(db, id(1));
  for (let i = 0; i < 8; i++) {
    await worker.processNext('source');
    clock = Math.max(clock, getLane(db, 'source').pausedUntil);
  }
  expect(chapter(1).fetchError).toBe('HangulPlanet sedang bermasalah (500).');
  expect(chapter(2).paragraphsSrc).not.toBeNull();
});

test('jeda dari server AI paling lama 30 menit', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  reply = () => ({ status: 429, headers: { 'retry-after': '86400' } });
  await worker.processNext('ai');
  expect(getLane(db, 'ai').pausedUntil - clock).toBe(1_800_000);
});

test('jeda mengikuti permintaan server AI', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  reply = () => ({ status: 429, headers: { 'retry-after': '90' } });
  await worker.processNext('ai');
  expect(getLane(db, 'ai').pausedUntil - clock).toBe(90_000);
});

test('gangguan di sumber tidak menghentikan jalur AI', async () => {
  ids = seedChapters(db, novelId, [1, 2]);
  db.update(chapters).set({ paragraphsSrc: null }).where(eq(chapters.id, id(2))).run();
  pages = { [`${NOVEL}/chapter-2`]: new SourceTransientError('HangulPlanet tidak bisa dihubungi.') };
  openChapter(db, id(1));
  await worker.processNext('source');
  expect(getLane(db, 'source').pausedUntil).toBeGreaterThan(clock);
  expect(await worker.processNext('ai')).toBe(true);
});

test('API key ditolak menghentikan jalur sampai dilanjutkan', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  reply = () => ({ status: 401 });
  await worker.processNext('ai');
  expect(getLane(db, 'ai')).toMatchObject({ needsAction: true, notice: expect.stringContaining('API key ditolak') });
  expect(await worker.processNext('ai')).toBe(false);
  reply = (req) => ({ text: goodAnswer(req) });
  resumeLane(db, 'ai');
  await worker.processNext('ai');
  expect(chapterState(db, id(1))).toBe('diterjemahkan');
});

test('nama model salah menghentikan jalur, bukan menggagalkan semua bab', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  reply = () => ({ status: 404 });
  await worker.processNext('ai');
  expect(getLane(db, 'ai')).toMatchObject({ needsAction: true, notice: expect.stringContaining('utama') });
  expect(chapter(1).translateError).toBeNull();
});

test('situs menolak: pekerjaan tetap antre sampai pemilik melanjutkan', async () => {
  ids = seedChapters(db, novelId, [1], false);
  pages = { [`${NOVEL}/chapter-1`]: new SourceBlockedError('Ditolak.') };
  openChapter(db, id(1));
  await worker.processNext('source');
  expect(await worker.processNext('source')).toBe(false);
  expect(chapterState(db, id(1))).toBe('antre');
  pages = { [`${NOVEL}/chapter-1`]: CHAPTER_MIXED };
  resumeLane(db, 'source');
  await worker.processNext('source');
  expect(chapter(1).paragraphsSrc).not.toBeNull();
});

test('hasil AI yang tidak lengkap membuat bab gagal', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  reply = () => ({ text: 'Maaf.' });
  await worker.processNext('ai');
  expect(chapter(1)).toMatchObject({ translateError: expect.any(String), paragraphsId: null });
  expect(chapterState(db, id(1))).toBe('gagal');
});

test('tanpa API key atau model, terjemahan menunggu', async () => {
  ids = seedChapters(db, novelId, [1]);
  saveSettings(db, SECRET, { mainModel: null });
  openChapter(db, id(1));
  expect(await worker.processNext('ai')).toBe(false);
  expect(ai.requests).toHaveLength(0);
});

test('istilah baru disimpan, istilah terkunci tidak ditimpa, dan dipakai di bab berikutnya', async () => {
  ids = seedChapters(db, novelId, [1, 2]);
  const text = 'Gyges met Merlin near the gate.';
  for (const n of [1, 2]) db.update(chapters).set({ paragraphsSrc: [text, 'A.', 'B.', 'C.'] }).where(eq(chapters.id, id(n))).run();
  db.insert(glossaryTerms).values({ novelId, source: 'Gyges', target: 'Gigas', kind: 'tokoh', locked: true }).run();
  reply = (req) => ({ text: goodAnswer(req, 'gyges | Salah | tokoh |\nMerlin | Merlin | tokoh | tua') });
  openChapter(db, id(1));
  await worker.processNext('ai');
  await worker.processNext('ai');
  expect(db.select().from(glossaryTerms).all().map((t) => [t.source, t.target])).toEqual([
    ['Gyges', 'Gigas'],
    ['Merlin', 'Merlin'],
  ]);
  const prompt = ai.requests[1]!.messages.at(-1)!.content;
  expect(prompt).toContain('Gyges | Gigas | tokoh');
  expect(prompt).toContain('Merlin | Merlin | tokoh | tua');
  for (const n of [2, 3, 4]) expect(prompt).toContain(`Terjemahan paragraf ${n} `);
  expect(prompt).not.toContain('Terjemahan paragraf 1 ');
});

test('dimatikan di tengah terjemahan: jalur tidak dijeda dan pekerjaan kembali antre', async () => {
  ids = seedChapters(db, novelId, [1]);
  openChapter(db, id(1));
  const stop = new AbortController();
  reply = () => (setTimeout(() => stop.abort(), 20), { hang: true });
  const stopping = createWorker({ db, secret: SECRET, now: () => new Date(clock), source: { get: async () => '' }, signal: stop.signal });
  expect(await stopping.processNext('ai')).toBe(false);
  expect(getLane(db, 'ai')).toMatchObject({ pausedUntil: 0, notice: null });
  expect(job('translate_chapter').status).toBe('queued');
});
