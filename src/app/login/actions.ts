'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyPassword } from '@/lib/auth/password';
import { createSession, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/auth/session';
import { loginAllowed, recordFailure } from '@/lib/auth/throttle';
import { getDb } from '@/lib/db/client';

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const db = getDb();
  const now = new Date();
  const h = await headers();
  const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'tidak-diketahui';

  if (!loginAllowed(db, ip, now)) return 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.';
  if (!verifyPassword(db, String(form.get('password') ?? ''))) {
    recordFailure(db, ip, now);
    return 'Kata sandi salah.';
  }
  (await cookies()).set(SESSION_COOKIE, createSession(db, now), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  });
  redirect('/');
}
