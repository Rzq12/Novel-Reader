'use server';

import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { getEnv } from '@/lib/env';
import { applySettings, parseSettingsForm, type SettingsErrors } from '@/lib/settings-form';

export interface SettingsState {
  errors: SettingsErrors;
  /** Waktu simpan terakhir, 0 kalau belum tersimpan. */
  savedAt: number;
}

export async function submitSettings(_: SettingsState, form: FormData): Promise<SettingsState> {
  await requireSession();
  const result = parseSettingsForm(form);
  if ('errors' in result) return { errors: result.errors, savedAt: 0 };
  applySettings(getDb(), getEnv().APP_SECRET, result.patch);
  revalidatePath('/', 'layout');
  return { errors: {}, savedAt: Date.now() };
}
