'use server';

import { revalidatePath } from 'next/cache';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { dropTerm, putTerm } from '@/lib/glossary';

export async function saveGlossary(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const db = getDb();
  const novelId = Number(form.get('work'));
  const id = form.get('id') ? Number(form.get('id')) : null;
  const refresh = () => revalidatePath(`/admin/karya/${novelId}/istilah`);
  if (form.get('act') === 'drop' && id !== null) {
    dropTerm(db, novelId, id);
    refresh();
    return { ok: 'Dihapus.' };
  }
  const result = putTerm(db, novelId, id, {
    source: String(form.get('source') ?? ''),
    target: String(form.get('target') ?? ''),
    kind: String(form.get('kind') ?? ''),
  });
  refresh();
  return 'error' in result ? result : { ok: 'Tersimpan.' };
}
