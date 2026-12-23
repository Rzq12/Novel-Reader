'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DEVICE_COOKIE, DEVICE_SECONDS, deviceToken, isKnownDevice } from '@/lib/auth/device';
import { verifyPassword } from '@/lib/auth/password';
import { createSession, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/auth/session';
import { loginAllowed, recordFailure } from '@/lib/auth/throttle';
import { getDb } from '@/lib/db/client';
import { getEnv } from '@/lib/env';

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const db = getDb();
  const now = new Date();
  const h = await headers();
  const jar = await cookies();
  const secret = getEnv().APP_SECRET;
  const known = isKnownDevice(db, secret, jar.get(DEVICE_COOKIE)?.value);
  const address = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'tidak-diketahui';
  const ip = known ? 'perangkat' : address;

  if (!loginAllowed(db, ip, now, known)) return 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.';
  if (!verifyPassword(db, String(form.get('password') ?? ''))) {
    recordFailure(db, ip, now);
    return 'Kata sandi salah.';
  }
  const options = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;
  jar.set(SESSION_COOKIE, createSession(db, now), { ...options, maxAge: SESSION_SECONDS });
  jar.set(DEVICE_COOKIE, deviceToken(db, secret), { ...options, maxAge: DEVICE_SECONDS });
  redirect('/');
}
