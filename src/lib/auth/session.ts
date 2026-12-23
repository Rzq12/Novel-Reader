import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '../db/client';
import { sessions } from '../db/schema';

export const SESSION_COOKIE = '__Host-sesi';
export const SESSION_SECONDS = 30 * 86_400;

const hash = (token: string) => createHash('sha256').update(token).digest('base64url');

/** Membuat sesi dan mengembalikan token untuk cookie. Yang disimpan hanya hash-nya. */
export function createSession(db: Db, now: Date): string {
  const token = randomBytes(32).toString('base64url');
  db.delete(sessions).where(lte(sessions.expiresAt, now.getTime())).run();
  db.insert(sessions)
    .values({ tokenHash: hash(token), expiresAt: now.getTime() + SESSION_SECONDS * 1000 })
    .run();
  return token;
}

export function readSession(db: Db, token: string | undefined, now: Date): boolean {
  if (!token) return false;
  const row = db
    .select({ at: sessions.expiresAt })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, now.getTime())))
    .get();
  return row !== undefined;
}
