import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import type { Db } from '../db/client';
import { sessions, users } from '../db/schema';
import type { SessionUser } from './users';

export { SESSION_COOKIE } from './cookie';
export const SESSION_SECONDS = 30 * 86_400;

const hash = (token: string) => createHash('sha256').update(token).digest('base64url');

/** Membuat sesi dan mengembalikan token untuk cookie. Yang disimpan hanya hash-nya. */
export function createSession(db: Db, userId: number, now: Date): string {
  const token = randomBytes(32).toString('base64url');
  db.delete(sessions).where(lte(sessions.expiresAt, now.getTime())).run();
  db.insert(sessions)
    .values({ tokenHash: hash(token), userId, expiresAt: now.getTime() + SESSION_SECONDS * 1000 })
    .run();
  return token;
}

/** Peran dibaca dari database setiap kali, jadi perubahan akses langsung berlaku. */
export function readSession(db: Db, token: string | undefined, now: Date): SessionUser | null {
  if (!token) return null;
  return (
    db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        email: users.email,
        role: users.role,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, now.getTime()), isNull(users.disabledAt)))
      .get() ?? null
  );
}

export const endSession = (db: Db, token: string | undefined): void =>
  void (token && db.delete(sessions).where(eq(sessions.tokenHash, hash(token))).run());
