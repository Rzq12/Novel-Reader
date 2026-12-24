import { and, eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, contentSources, dailyUsage, jobs, novels, readingProgress } from '@/lib/db/schema';
import { queueBacklog } from '@/lib/jobs/backlog';
import { complete, defer, enqueue, fail } from '@/lib/jobs/queue';
import { openChapter } from '@/lib/jobs/reading';
import { saveSettings } from '@/lib/settings';
import { wibDate } from '@/lib/time';
import { addDays, addMinutes, OWNER, SECRET, seedChapters, seedNovel, T0, testDb } from '../helpers/db';

let db: Db;
beforeEach(() => {
  db = testDb();
});
const checked = { lastCheckedAt: T0.getTime() };
const waiting = () =>
  db
    .select({ type: jobs.type, target: jobs.targetId })
    .from(jobs)
    .where(eq(jobs.status, 'queued'))
    .all()
    .map((j) => [j.type, j.target]);
/** Menjalankan satu jalur sampai habis, seolah tiap pekerjaan berhasil. Mengembalikan urutan sasarannya. */
function drain(lane: 'source' | 'ai'): number[] {
  const done: number[] = [];
  while (queueBacklog(db, lane, T0)) {
    const job = db.select().from(jobs).where(and(eq(jobs.lane, lane), eq(jobs.status, 'queued'))).get()!;
    if (job.type === 'fetch_chapter') db.update(chapters).set({ paragraphsSrc: ['Teks.'] }).where(eq(chapters.id, job.targetId)).run();
    if (job.type === 'translate_chapter') db.update(chapters).set({ paragraphsId: ['Teks.'] }).where(eq(chapters.id, job.targetId)).run();
    complete(db, job.id);
    done.push(job.targetId);
    if (done.length > 50) throw new Error('Tidak pernah habis.');
  }
  return done;
}
const read = (novelId: number, chapterId: number, at: Date) =>
  db.insert(readingProgress).values({ userId: OWNER.id, novelId, chapterId, paragraph: 0, updatedAt: at.getTime() }).run();

test('semua bab diambil lalu diterjemahkan tanpa dibuka', () => {
  const ids = [...seedChapters(db, seedNovel(db, 'a', { rights: 'bacaan_pribadi', allowTranslation: false, ...checked }), [1, 2, 3], false).values()];
  expect(queueBacklog(db, 'ai', T0)).toBe(false);
  expect(drain('source')).toEqual(ids);
  expect(drain('ai')).toEqual(ids);
});

test('mulai dari posisi baca di novel yang terakhir dibaca, lalu bab yang terlewat', () => {
  const a = seedNovel(db, 'a', checked);
  const b = seedNovel(db, 'b', checked);
  const inA = seedChapters(db, a, [1, 2, 3, 4]);
  const inB = seedChapters(db, b, [1, 2]);
  read(a, inA.get(3)!, addMinutes(T0, 5));
  read(b, inB.get(1)!, T0);
  expect(drain('ai')).toEqual([inA.get(3), inA.get(4), inA.get(1), inA.get(2), inB.get(1), inB.get(2)]);
});

test('hanya satu pekerjaan yang ditambahkan, dan bab yang dibuka tetap didahulukan', () => {
  const ids = seedChapters(db, seedNovel(db, 'a', checked), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(queueBacklog(db, 'ai', T0)).toBe(true);
  expect(queueBacklog(db, 'ai', T0)).toBe(false);
  expect(waiting()).toEqual([['translate_chapter', ids.get(1)]]);
  saveSettings(db, SECRET, { windowSize: 0 });
  openChapter(db, ids.get(9)!);
  const priority = (n: number) => db.select().from(jobs).where(eq(jobs.targetId, ids.get(n)!)).get()!.priority;
  expect(priority(9)).toBeLessThan(priority(1));
});

test('terjemahan yang menunggu teks tidak menahan bab lain yang teksnya sudah ada', () => {
  const novel = seedNovel(db, 'a', checked);
  const ready = seedChapters(db, novel, [1]).get(1)!;
  const empty = seedChapters(db, novel, [2], false).get(2)!;
  enqueue(db, { type: 'translate_chapter', targetId: empty, priority: 0 });
  expect(queueBacklog(db, 'ai', T0)).toBe(true);
  expect(waiting()).toContainEqual(['translate_chapter', ready]);
});

test('yang tidak diizinkan, gagal, ditolak, atau sudah dihapus tidak disentuh', () => {
  const skip = (slug: string, patch: Partial<typeof novels.$inferInsert>, withText: boolean) => seedChapters(db, seedNovel(db, slug, { ...checked, ...patch }), [1], withText);
  for (const withText of [true, false]) {
    skip(`belum-${withText}`, { rights: 'belum_diverifikasi' }, withText);
    skip(`tautan-${withText}`, { rights: 'tautan_saja' }, withText);
    skip(`hapus-${withText}`, { deletedAt: 1 }, withText);
  }
  skip('tanpa-terjemahan', { allowTranslation: false }, true);
  skip('indonesia', { language: 'id' }, true);
  const failed = seedChapters(db, seedNovel(db, 'gagal', checked), [1, 2], false);
  db.update(chapters).set({ fetchError: 'Terkunci.' }).where(eq(chapters.id, failed.get(1)!)).run();
  db.update(chapters).set({ paragraphsSrc: ['Teks.'], translateError: 'Ditolak.' }).where(eq(chapters.id, failed.get(2)!)).run();
  expect([drain('source'), drain('ai')]).toEqual([[], []]);
});

test('sebagian batas harian disisakan untuk bab yang dibuka', () => {
  seedChapters(db, seedNovel(db, 'a', checked), [1]);
  const used = (count: number) => {
    db.delete(dailyUsage).run();
    db.insert(dailyUsage).values({ date: wibDate(T0), count }).run();
  };
  saveSettings(db, SECRET, { dailyLimit: 20 });
  used(18);
  expect(queueBacklog(db, 'ai', T0)).toBe(false);
  expect(queueBacklog(db, 'ai', addDays(T0, 1))).toBe(true);
  db.delete(jobs).run();
  used(17);
  expect(queueBacklog(db, 'ai', T0)).toBe(true);
});

test('pekerjaan yang ditunda ke besok menahan tambahan baru', () => {
  const ids = seedChapters(db, seedNovel(db, 'a', checked), [1, 2]);
  defer(db, enqueue(db, { type: 'translate_chapter', targetId: ids.get(1)!, priority: 0 }), addDays(T0, 1));
  expect(queueBacklog(db, 'ai', T0)).toBe(false);
});

test('daftar bab diperiksa sekali sehari supaya bab baru ikut diambil', () => {
  const due = seedNovel(db, 'a', { lastCheckedAt: addDays(T0, -1).getTime() });
  seedNovel(db, 'baru-diperiksa', { lastCheckedAt: addMinutes(T0, -60).getTime() });
  seedNovel(db, 'tanpa-izin', { rights: 'belum_diverifikasi' });
  seedNovel(db, 'manual', { sourceId: null, sourceUrl: 'https://contoh.id/novel' });
  expect(queueBacklog(db, 'source', T0)).toBe(true);
  expect(waiting()).toEqual([['refresh_novel', due]]);
  expect(queueBacklog(db, 'source', T0)).toBe(false);
});

test.each(['source', 'ai'] as const)('jalur %s: tiga kegagalan beruntun menghentikan novel itu sehari, novel lain tetap jalan', (lane) => {
  const withText = lane === 'ai';
  const a = seedChapters(db, seedNovel(db, 'a', { lastCheckedAt: addDays(T0, 2).getTime() }), [1, 2, 3, 4, 5], withText);
  const b = seedChapters(db, seedNovel(db, 'b', { createdAt: 1, lastCheckedAt: addDays(T0, 2).getTime() }), [1], withText);
  const failNext = () => {
    expect(queueBacklog(db, lane, T0)).toBe(true);
    const job = db.select().from(jobs).where(eq(jobs.status, 'queued')).get()!;
    fail(db, job.id, 'Rusak.');
    db.update(chapters).set(withText ? { translateError: 'Rusak.' } : { fetchError: 'Rusak.' }).where(eq(chapters.id, job.targetId)).run();
    return job.targetId;
  };
  expect([failNext(), failNext(), failNext(), failNext()]).toEqual([a.get(1), a.get(2), a.get(3), b.get(1)]);
  expect(queueBacklog(db, lane, T0)).toBe(false);
  expect(queueBacklog(db, lane, addDays(T0, 1))).toBe(true);
  expect(waiting()[0]![1]).toBe(a.get(4));
});

test('sumber yang dimatikan admin tidak diambil', () => {
  seedChapters(db, seedNovel(db, 'a'), [1], false);
  db.update(contentSources).set({ enabled: false }).run();
  expect(queueBacklog(db, 'source', T0)).toBe(false);
});

test('bisa dimatikan', () => {
  seedChapters(db, seedNovel(db, 'a', checked), [1]);
  seedChapters(db, seedNovel(db, 'b'), [1], false);
  saveSettings(db, SECRET, { autoAll: false });
  expect([queueBacklog(db, 'source', T0), queueBacklog(db, 'ai', T0)]).toEqual([false, false]);
});
