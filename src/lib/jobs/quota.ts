import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { dailyUsage, jobs } from '../db/schema';
import { wibDate } from '../time';

export const usedToday = (db: Db, now: Date): number =>
  db.select().from(dailyUsage).where(eq(dailyUsage.date, wibDate(now))).get()?.count ?? 0;

/** Memotong satu bab dari batas harian. Percobaan ulang pekerjaan yang sama di hari yang sama tidak dihitung lagi. */
export function reserveQuota(db: Db, jobId: number, limit: number, now: Date): boolean {
  const date = wibDate(now);
  return db.transaction(
    (tx) => {
      const job = tx.select({ date: jobs.quotaDate }).from(jobs).where(eq(jobs.id, jobId)).get();
      if (job?.date === date) return true;
      const used = tx.select().from(dailyUsage).where(eq(dailyUsage.date, date)).get()?.count ?? 0;
      if (used >= limit) return false;
      tx.insert(dailyUsage)
        .values({ date, count: 1 })
        .onConflictDoUpdate({ target: dailyUsage.date, set: { count: sql`${dailyUsage.count} + 1` } })
        .run();
      tx.update(jobs).set({ quotaDate: date }).where(eq(jobs.id, jobId)).run();
      return true;
    },
    { behavior: 'immediate' },
  );
}
