'use server';

import { revalidatePath } from 'next/cache';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { addTerm, deleteTerm, renameTerm, type Taxonomy } from '@/lib/works';

const refresh = () => revalidatePath('/', 'layout');
const typeOf = (form: FormData): Taxonomy => {
  const type = form.get('type');
  return type === 'tag' || type === 'orang' ? type : 'genre';
};

export async function createTerm(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = addTerm(getDb(), typeOf(form), String(form.get('name') ?? ''));
  refresh();
  return 'error' in result ? result : { ok: 'Ditambahkan.' };
}

export async function updateTerm(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = renameTerm(getDb(), typeOf(form), Number(form.get('id')), String(form.get('name') ?? ''));
  refresh();
  return 'error' in result ? result : { ok: 'Tersimpan.' };
}

export async function removeTerm(form: FormData): Promise<void> {
  await requireAdmin();
  deleteTerm(getDb(), typeOf(form), Number(form.get('id')));
  refresh();
}
