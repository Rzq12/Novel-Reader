import { count, gt, lte, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { loginAttempts } from '../db/schema';

const WINDOW = 15 * 60_000;
const PER_IP = 5;
const TOTAL = 30;

export function loginAllowed(db: Db, ip: string, now: Date): boolean {
  const row = db
    .select({ total: count(), mine: sql<number>`coalesce(sum(${loginAttempts.ip} = ${ip}), 0)` })
    .from(loginAttempts)
    .where(gt(loginAttempts.at, now.getTime() - WINDOW))
    .get()!;
  return row.total < TOTAL && row.mine < PER_IP;
}

export function recordFailure(db: Db, ip: string, now: Date): void {
  db.delete(loginAttempts).where(lte(loginAttempts.at, now.getTime() - WINDOW)).run();
  db.insert(loginAttempts).values({ ip, at: now.getTime() }).run();
}
