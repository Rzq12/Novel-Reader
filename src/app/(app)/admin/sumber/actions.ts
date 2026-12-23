'use server';

import { revalidatePath } from 'next/cache';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { saveSource } from '@/lib/imports';

export async function updateSource(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const input = { terms: String(form.get('terms') ?? ''), enabled: form.get('enabled') === 'on' };
  saveSource(getDb(), Number(form.get('id')), input, new Date());
  revalidatePath('/', 'layout');
  return { ok: 'Tersimpan.' };
}
