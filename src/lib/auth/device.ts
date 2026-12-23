import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db/client';
import { readSetting } from '../settings';
import { PASSWORD_KEY } from './password';

export const DEVICE_COOKIE = '__Host-perangkat';
export const DEVICE_SECONDS = 365 * 86_400;

/**
 * Penanda perangkat yang pernah berhasil masuk. Bukan pengganti kata sandi: hanya membuat pemilik
 * tidak ikut terkunci saat orang lain menebak-nebak. Tidak berlaku lagi kalau kata sandi berganti.
 */
export const deviceToken = (db: Db, secret: string): string =>
  createHmac('sha256', secret).update(`perangkat:${readSetting(db, PASSWORD_KEY) ?? ''}`).digest('base64url');

export function isKnownDevice(db: Db, secret: string, token: string | undefined): boolean {
  const given = Buffer.from(token ?? '');
  const expected = Buffer.from(deviceToken(db, secret));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
