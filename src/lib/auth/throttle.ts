import { and, count, eq, gt, lte, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { loginAttempts } from '../db/schema';

const LIMITS = {
  masuk: { window: 15 * 60_000, perIp: 5, total: 30 },
  daftar: { window: 60 * 60_000, perIp: 5, total: 50 },
};
const LONGEST = 60 * 60_000;
type Scope = keyof typeof LIMITS;

/** Batas gabungan tidak berlaku untuk perangkat yang dikenal, supaya orang lain tidak bisa mengunci pemiliknya. */
export function loginAllowed(db: Db, ip: string, now: Date, known = false, scope: Scope = 'masuk'): boolean {
  const { window, perIp, total } = LIMITS[scope];
  const row = db
    .select({ total: count(), mine: sql<number>`coalesce(sum(${loginAttempts.ip} = ${ip}), 0)` })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.scope, scope), gt(loginAttempts.at, now.getTime() - window)))
    .get()!;
  return (known || row.total < total) && row.mine < perIp;
}

export function recordAttempt(db: Db, ip: string, now: Date, scope: Scope = 'masuk'): void {
  db.delete(loginAttempts).where(lte(loginAttempts.at, now.getTime() - LONGEST)).run();
  db.insert(loginAttempts).values({ scope, ip, at: now.getTime() }).run();
}
