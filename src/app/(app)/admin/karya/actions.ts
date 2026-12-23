'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import type { FieldErrors } from '@/lib/auth/users';
import { getDb } from '@/lib/db/client';
import { publishClean, requestAll } from '@/lib/translations';
import { parseWork, saveWork, setDeleted, setFeatured, setWorkVisibility } from '@/lib/works';

const refresh = () => revalidatePath('/', 'layout');
const idOf = (form: FormData) => Number(form.get('id'));

export interface WorkState {
  errors: FieldErrors;
  savedAt: number;
}

export async function submitWork(_: WorkState, form: FormData): Promise<WorkState> {
  const user = await requireAdmin();
  const id = form.get('id') ? idOf(form) : null;
  const parsed = parseWork(form);
  if ('errors' in parsed) return { errors: parsed.errors, savedAt: 0 };
  const result = saveWork(getDb(), id, parsed.input, user.id, new Date());
  if ('errors' in result) return { errors: result.errors, savedAt: 0 };
  refresh();
  if (id === null) redirect(`/admin/karya/${result.id}/bab`);
  return { errors: {}, savedAt: Date.now() };
}

export async function changeVisibility(form: FormData): Promise<void> {
  await requireAdmin();
  setWorkVisibility(getDb(), idOf(form), form.get('to') === 'terbit' ? 'terbit' : 'draf', new Date());
  refresh();
}

export async function changeFeatured(form: FormData): Promise<void> {
  await requireAdmin();
  setFeatured(getDb(), idOf(form), form.get('to') === '1', new Date());
  refresh();
}

export async function removeWork(form: FormData): Promise<void> {
  await requireAdmin();
  setDeleted(getDb(), idOf(form), true, new Date());
  refresh();
}

export async function restoreWork(form: FormData): Promise<void> {
  await requireAdmin();
  setDeleted(getDb(), idOf(form), false, new Date());
  refresh();
}

export async function translateAll(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = requestAll(getDb(), idOf(form));
  refresh();
  if ('error' in result) return result;
  return { ok: result.queued > 0 ? `${result.queued} bab masuk antrean.` : 'Semua bab yang ada teksnya sudah diterjemahkan.' };
}

export async function approveClean(_: Outcome, form: FormData): Promise<Outcome> {
  const user = await requireAdmin();
  const { published, left } = publishClean(getDb(), idOf(form), user.id, new Date());
  refresh();
  return { ok: `${published} terjemahan diterbitkan${left > 0 ? `, ${left} masih perlu dilihat satu per satu` : ''}.` };
}
