import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openDb } from '@/lib/db/client';
import { jobs, novels } from '@/lib/db/schema';
import { backupDatabase, backupDue, beat, pruneJobs, workerHealthy } from '@/worker/maintenance';
import { addDays, addMinutes, seedNovel, T0, testDb } from '../helpers/db';

let dir: string;
beforeEach(() => void (dir = mkdtempSync(path.join(tmpdir(), 'novel-'))));
afterEach(() => rmSync(dir, { recursive: true }));

test('menyisakan 7 salinan terbaru yang bisa dibuka', async () => {
  const db = testDb();
  seedNovel(db);
  writeFileSync(path.join(dir, 'catatan.txt'), 'jangan dihapus');
  for (let day = 0; day < 9; day++) await backupDatabase(db, dir, addDays(T0, day));
  const files = readdirSync(dir).filter((f) => f.endsWith('.db')).sort();
  expect(files).toHaveLength(7);
  expect(files[0]).toBe('novel-2026-12-25.db');
  expect(readdirSync(dir)).toContain('catatan.txt');
  const copy = openDb(path.join(dir, files.at(-1)!));
  expect(copy.select().from(novels).all()).toHaveLength(1);
  copy.$client.close();
});

test('backup dijadwalkan sekali sehari setelah pukul 03.00 WIB', async () => {
  expect(backupDue(dir, new Date('2026-12-23T19:59:00Z'))).toBe(false);
  const at = new Date('2026-12-23T20:00:00Z');
  expect(backupDue(dir, at)).toBe(true);
  await backupDatabase(testDb(), dir, at);
  expect(backupDue(dir, addMinutes(at, 60))).toBe(false);
  expect(backupDue(dir, addDays(at, 1))).toBe(true);
});

test('tanda hidup worker', () => {
  const db = testDb();
  expect(workerHealthy(db, T0)).toBe(false);
  beat(db, T0);
  expect(workerHealthy(db, addMinutes(T0, 1))).toBe(true);
  expect(workerHealthy(db, addMinutes(T0, 3))).toBe(false);
});

test('riwayat pekerjaan lama dibersihkan, yang aktif tidak', () => {
  const db = testDb();
  const old = { lane: 'source' as const, type: 'refresh_novel' as const, priority: 0, createdAt: T0.getTime() };
  db.insert(jobs).values([{ ...old, targetId: 1, status: 'done' }, { ...old, targetId: 2 }]).run();
  pruneJobs(db, addDays(T0, 8));
  expect(db.select().from(jobs).all().map((j) => j.targetId)).toEqual([2]);
});
