import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { writeTx, type Db } from '../db/client';
import { sessions } from '../db/schema';
import { readSetting, writeSetting } from '../settings';

export const PASSWORD_KEY = 'adminPasswordHash';
const derive = (password: string, salt: Buffer) =>
  scryptSync(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

export function verifyPassword(db: Db, password: string): boolean {
  const [salt, hash] = (readSetting(db, PASSWORD_KEY) ?? '').split('.').map((p) => Buffer.from(p, 'base64url'));
  if (!salt?.length || hash?.length !== 32) return false;
  return timingSafeEqual(derive(password, salt), hash);
}

/** Menyamakan hash dengan kata sandi dari environment. Kalau berganti, semua perangkat keluar. */
export function syncAdminPassword(db: Db, password: string): void {
  if (verifyPassword(db, password)) return;
  const salt = randomBytes(16);
  const value = `${salt.toString('base64url')}.${derive(password, salt).toString('base64url')}`;
  writeTx(db, () => {
    writeSetting(db, PASSWORD_KEY, value);
    db.delete(sessions).run();
  });
}
