'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { getEnv } from '@/lib/env';
import { startModelTest } from '@/lib/model-test';
import { applySettings } from '@/lib/settings-form';

export async function submitTest(_: string | null, form: FormData): Promise<string | null> {
  await requireSession();
  const result = startModelTest(getDb(), Number(form.get('chapter')), form.getAll('model').map(String));
  if ('error' in result) return result.error;
  redirect(`/pengaturan/uji/${result.id}`);
}

export async function chooseModel(form: FormData): Promise<void> {
  await requireSession();
  const mainModel = String(form.get('model') ?? '').trim();
  if (mainModel) applySettings(getDb(), getEnv().APP_SECRET, { mainModel });
  revalidatePath('/', 'layout');
}
