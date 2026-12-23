import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { openDb, writeTx } from '@/lib/db/client';
import { glossaryTerms, jobs } from '@/lib/db/schema';
import { seedChapters, seedNovel, testDb } from '../helpers/db';

test('nomor bab unik per novel', () => {
  const db = testDb();
  const novel = seedNovel(db);
  seedChapters(db, novel, [1]);
  expect(() => seedChapters(db, novel, [1])).toThrow();
  expect(() => seedChapters(db, seedNovel(db, 'lain'), [1])).not.toThrow();
});

test('istilah unik tanpa membedakan huruf besar', () => {
  const db = testDb();
  const novelId = seedNovel(db);
  const term = { novelId, target: 'Gyges', kind: 'tokoh' as const, note: '' };
  db.insert(glossaryTerms).values({ ...term, source: 'Gyges' }).run();
  expect(() => db.insert(glossaryTerms).values({ ...term, source: 'GYGES' }).run()).toThrow();
});

test('pekerjaan aktif tidak bisa ganda, tetapi boleh diulang setelah selesai', () => {
  const db = testDb();
  const job = { type: 'fetch_chapter' as const, lane: 'source' as const, targetId: 1, priority: 0, createdAt: 0 };
  db.insert(jobs).values({ ...job, status: 'done' }).run();
  db.insert(jobs).values(job).run();
  expect(() => db.insert(jobs).values(job).run()).toThrow();
});

test('bab harus punya novel', () => {
  const db = testDb();
  expect(() => seedChapters(db, 999, [1])).toThrow();
});

test('transaksi tulis mengunci sejak awal, jadi web dan worker tidak bertabrakan', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'novel-'));
  const [web, worker] = [openDb(path.join(dir, 'a.db')), openDb(path.join(dir, 'a.db'))];
  worker.$client.pragma('busy_timeout = 0');
  writeTx(web, () => expect(() => seedNovel(worker)).toThrow(/locked/));
  expect(seedNovel(worker)).toBe(1);
  web.$client.close();
  worker.$client.close();
  rmSync(dir, { recursive: true });
});
