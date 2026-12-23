import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { and, inArray, lt } from 'drizzle-orm';
import type { Db } from '../lib/db/client';
import { jobs } from '../lib/db/schema';
import { readSetting, writeSetting } from '../lib/settings';
import { wibDate } from '../lib/time';

const KEEP = 7;
const BACKUP_HOUR_WIB = 3;
const HOUR = 3_600_000;
const HEARTBEAT = 'workerHeartbeat';

const fileFor = (now: Date) => `novel-${wibDate(now)}.db`;

/** Salinan harian, dibuat setelah pukul 03.00 WIB. Kalau worker sempat mati, dibuat saat menyala. */
export const backupDue = (dir: string, now: Date): boolean =>
  new Date(now.getTime() + 7 * HOUR).getUTCHours() >= BACKUP_HOUR_WIB && !existsSync(path.join(dir, fileFor(now)));

export async function backupDatabase(db: Db, dir: string, now: Date): Promise<void> {
  mkdirSync(dir, { recursive: true });
  const target = path.join(dir, fileFor(now));
  // Ditulis ke nama sementara dulu, supaya salinan setengah jadi tidak dianggap sah.
  await db.$client.backup(`${target}.part`);
  renameSync(`${target}.part`, target);
  const old = readdirSync(dir)
    .filter((f) => /^novel-\d{4}-\d{2}-\d{2}\.db$/.test(f))
    .sort()
    .slice(0, -KEEP);
  for (const file of old) rmSync(path.join(dir, file));
}

export const beat = (db: Db, now: Date): void => writeSetting(db, HEARTBEAT, String(now.getTime()));

export const workerHealthy = (db: Db, now: Date): boolean =>
  now.getTime() - Number(readSetting(db, HEARTBEAT) ?? 0) < 2 * 60_000;

export const pruneJobs = (db: Db, now: Date): void =>
  void db
    .delete(jobs)
    .where(and(inArray(jobs.status, ['done', 'failed']), lt(jobs.createdAt, now.getTime() - 7 * 24 * HOUR)))
    .run();
