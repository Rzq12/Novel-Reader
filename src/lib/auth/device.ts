import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db/client';
import { passwordHashOf } from './users';

export const DEVICE_COOKIE = '__Host-perangkat';
export const DEVICE_SECONDS = 365 * 86_400;

/**
 * Penanda perangkat yang pernah berhasil masuk. Bukan pengganti kata sandi: hanya membuat pemiliknya
 * tidak ikut terkunci saat orang lain menebak-nebak. Tidak berlaku lagi kalau kata sandi berganti.
 */
export const deviceToken = (db: Db, secret: string, userId: number): string =>
  `${userId}.${createHmac('sha256', secret).update(`perangkat:${userId}:${passwordHashOf(db, userId) ?? ''}`).digest('base64url')}`;

export function isKnownDevice(db: Db, secret: string, token: string | undefined): boolean {
  const userId = Number(token?.match(/^(\d+)\./)?.[1] ?? NaN);
  if (!Number.isSafeInteger(userId) || passwordHashOf(db, userId) === null) return false;
  const given = Buffer.from(token!);
  const expected = Buffer.from(deviceToken(db, secret, userId));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
