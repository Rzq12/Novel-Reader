'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { approveImport, rejectImport, retryImport, submitImports, type Submitted } from '@/lib/imports';

const refresh = () => revalidatePath('/', 'layout');

export async function submitLinks(_: Submitted[] | null, form: FormData): Promise<Submitted[]> {
  const user = await requireAdmin();
  const results = submitImports(getDb(), String(form.get('links') ?? '').slice(0, 20_000), user.id, new Date());
  refresh();
  return results;
}

export async function acceptImport(_: Outcome, form: FormData): Promise<Outcome> {
  const user = await requireAdmin();
  const rights = form.get('private') === 'on' ? 'bacaan_pribadi' : 'belum_diverifikasi';
  const result = approveImport(getDb(), Number(form.get('id')), user.id, form.get('publish') === '1', new Date(), rights);
  if ('error' in result) return result;
  refresh();
  redirect(`/admin/karya/${result.novelId}`);
}

export async function refuseImport(_: Outcome, form: FormData): Promise<Outcome> {
  const user = await requireAdmin();
  const result = rejectImport(getDb(), Number(form.get('id')), user.id, new Date());
  refresh();
  return 'error' in result ? result : { ok: 'Impor ditolak.' };
}

export async function repeatImport(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = retryImport(getDb(), Number(form.get('id')), new Date());
  refresh();
  return 'error' in result ? result : { ok: 'Masuk antrean lagi.' };
}
