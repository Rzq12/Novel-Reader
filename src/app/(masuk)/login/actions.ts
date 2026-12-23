'use server';

import { redirect } from 'next/navigation';
import { loginAllowed, recordAttempt } from '@/lib/auth/throttle';
import { checkLogin } from '@/lib/auth/users';
import { signIn, visitor } from '@/lib/auth/visitor';
import { getDb } from '@/lib/db/client';

export interface LoginState {
  error: string;
  username: string;
}

export async function login(_: LoginState | null, form: FormData): Promise<LoginState> {
  const db = getDb();
  const now = new Date();
  const username = String(form.get('username') ?? '').slice(0, 200);
  const { key, known } = await visitor(db);
  if (!loginAllowed(db, key, now, known)) return { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.', username };
  const user = checkLogin(db, username, String(form.get('password') ?? '').slice(0, 200));
  if (!user) {
    recordAttempt(db, key, now);
    return { error: 'Nama pengguna atau kata sandi salah.', username };
  }
  await signIn(db, user.id, now);
  redirect('/');
}
