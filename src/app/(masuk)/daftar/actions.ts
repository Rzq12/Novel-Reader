'use server';

import { redirect } from 'next/navigation';
import { loginAllowed, recordAttempt } from '@/lib/auth/throttle';
import { fieldErrors, RegisterForm, registerUser, registrationOpen, type FieldErrors } from '@/lib/auth/users';
import { signIn, visitor } from '@/lib/auth/visitor';
import { getDb } from '@/lib/db/client';

export interface RegisterState {
  errors: FieldErrors;
  values: Record<string, string>;
}

export async function register(_: RegisterState, form: FormData): Promise<RegisterState> {
  const db = getDb();
  const now = new Date();
  const text = (name: string) => String(form.get(name) ?? '');
  const values = { username: text('username'), displayName: text('displayName'), email: text('email') };
  if (!registrationOpen(db)) return { errors: { '': 'Pendaftaran sedang ditutup.' }, values };
  const { key } = await visitor(db);
  if (!loginAllowed(db, key, now, false, 'daftar')) return { errors: { '': 'Terlalu banyak pendaftaran. Coba lagi dalam satu jam.' }, values };
  const input = RegisterForm.safeParse({ ...values, password: text('password') });
  if (!input.success) return { errors: fieldErrors(input.error), values };
  recordAttempt(db, key, now, 'daftar');
  const result = registerUser(db, input.data, now);
  if ('errors' in result) return { errors: result.errors, values };
  await signIn(db, result.id, now);
  redirect('/');
}
