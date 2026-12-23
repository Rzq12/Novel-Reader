import { cookies, headers } from 'next/headers';
import type { Db } from '../db/client';
import { getEnv } from '../env';
import { DEVICE_COOKIE, DEVICE_SECONDS, deviceToken, isKnownDevice } from './device';
import { createSession, SESSION_COOKIE, SESSION_SECONDS } from './session';

/** Penanda pengunjung untuk membatasi percobaan. Perangkat yang pernah masuk dihitung terpisah dari alamat IP. */
export async function visitor(db: Db): Promise<{ key: string; known: boolean }> {
  const h = await headers();
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  const known = isKnownDevice(db, getEnv().APP_SECRET, token);
  const address = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'tidak-diketahui';
  return { key: known ? `perangkat-${token!.split('.')[0]}` : address, known };
}

export async function signIn(db: Db, userId: number, now: Date): Promise<void> {
  const jar = await cookies();
  const options = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;
  jar.set(SESSION_COOKIE, createSession(db, userId, now), { ...options, maxAge: SESSION_SECONDS });
  jar.set(DEVICE_COOKIE, deviceToken(db, getEnv().APP_SECRET, userId), { ...options, maxAge: DEVICE_SECONDS });
}
