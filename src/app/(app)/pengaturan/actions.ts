'use server';

import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/auth/guard';
import { loginAllowed, recordAttempt } from '@/lib/auth/throttle';
import { changePassword, fieldErrors, PasswordForm, ProfileForm, updateProfile, type FieldErrors } from '@/lib/auth/users';
import { signIn } from '@/lib/auth/visitor';
import { getDb } from '@/lib/db/client';

export interface FormState {
  errors: FieldErrors;
  /** Waktu simpan terakhir, 0 kalau belum tersimpan. */
  savedAt: number;
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireSession();
  const input = ProfileForm.safeParse({ displayName: form.get('displayName'), email: form.get('email') });
  if (!input.success) return { errors: fieldErrors(input.error), savedAt: 0 };
  const errors = updateProfile(getDb(), user.id, input.data);
  if (errors) return { errors, savedAt: 0 };
  revalidatePath('/', 'layout');
  return { errors: {}, savedAt: Date.now() };
}

export async function savePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireSession();
  const db = getDb();
  const now = new Date();
  const key = `sandi-${user.id}`;
  if (!loginAllowed(db, key, now, true)) return { errors: { current: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' }, savedAt: 0 };
  const input = PasswordForm.safeParse({ current: form.get('current'), password: form.get('password') });
  if (!input.success) return { errors: fieldErrors(input.error), savedAt: 0 };
  const errors = changePassword(db, user.id, input.data);
  if (errors) {
    recordAttempt(db, key, now);
    return { errors, savedAt: 0 };
  }
  // Semua perangkat dikeluarkan, lalu perangkat ini masuk lagi.
  await signIn(db, user.id, now);
  return { errors: {}, savedAt: Date.now() };
}
