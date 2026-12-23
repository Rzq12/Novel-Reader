import { eq } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { jobs } from '@/lib/db/schema';
import { claimNext, complete, defer, enqueue, fail, requeueRunning } from '@/lib/jobs/queue';
import { addMinutes, seedChapters, seedNovel, T0, testDb } from '../helpers/db';

const setup = (numbers = [1, 2], withText = true) => {
  const db = testDb();
  return { db, ids: seedChapters(db, seedNovel(db), numbers, withText) };
};

test('pekerjaan yang sama tidak antre dua kali dan memakai prioritas tertinggi', () => {
  const { db } = setup();
  const first = enqueue(db, { type: 'fetch_chapter', targetId: 1, priority: 1 });
  expect(enqueue(db, { type: 'fetch_chapter', targetId: 1, priority: 0 })).toBe(first);
  expect(enqueue(db, { type: 'fetch_chapter', targetId: 1, priority: 2 })).toBe(first);
  expect(db.select().from(jobs).all()).toMatchObject([{ priority: 0, lane: 'source' }]);
});

test('jalur terpisah dan diurutkan menurut prioritas lalu nomor bab', () => {
  const { db, ids } = setup([1, 2, 3]);
  enqueue(db, { type: 'translate_chapter', targetId: ids.get(3)!, priority: 1 });
  enqueue(db, { type: 'translate_chapter', targetId: ids.get(2)!, priority: 1 });
  enqueue(db, { type: 'translate_chapter', targetId: ids.get(1)!, priority: 2 });
  enqueue(db, { type: 'fetch_chapter', targetId: ids.get(1)!, priority: 0 });
  const order = [1, 2, 3].map(() => claimNext(db, 'ai', T0)?.targetId);
  expect(order).toEqual([ids.get(2), ids.get(3), ids.get(1)]);
  expect(claimNext(db, 'ai', T0)).toBeNull();
  expect(claimNext(db, 'source', T0)?.type).toBe('fetch_chapter');
});

test('terjemahan menunggu teks asli', () => {
  const { db, ids } = setup([1], false);
  enqueue(db, { type: 'translate_chapter', targetId: ids.get(1)!, priority: 0 });
  expect(claimNext(db, 'ai', T0)).toBeNull();
});

test('pekerjaan yang ditunda baru diambil setelah waktunya', () => {
  const { db } = setup();
  enqueue(db, { type: 'refresh_novel', targetId: 1, priority: 0 });
  const job = claimNext(db, 'source', T0)!;
  defer(db, job.id, addMinutes(T0, 10));
  expect(claimNext(db, 'source', addMinutes(T0, 9))).toBeNull();
  expect(claimNext(db, 'source', addMinutes(T0, 10))?.id).toBe(job.id);
});

test('selesai dan gagal tercatat', () => {
  const { db } = setup();
  const a = enqueue(db, { type: 'refresh_novel', targetId: 1, priority: 0 });
  const b = enqueue(db, { type: 'refresh_novel', targetId: 2, priority: 0 });
  complete(db, a);
  fail(db, b, 'rusak');
  const status = (id: number) => db.select().from(jobs).where(eq(jobs.id, id)).get();
  expect(status(a)).toMatchObject({ status: 'done', error: null });
  expect(status(b)).toMatchObject({ status: 'failed', error: 'rusak' });
});

test('pekerjaan macet kembali antre', () => {
  const { db } = setup();
  enqueue(db, { type: 'refresh_novel', targetId: 1, priority: 0 });
  const job = claimNext(db, 'source', T0)!;
  expect(claimNext(db, 'source', T0)).toBeNull();
  expect(requeueRunning(db)).toBe(1);
  expect(claimNext(db, 'source', T0)?.id).toBe(job.id);
});
