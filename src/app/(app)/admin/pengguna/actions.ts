'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/guard';
import { setAccess, setRegistration } from '@/lib/auth/users';
import { getDb } from '@/lib/db/client';

export async function changeAccess(form: FormData): Promise<void> {
  const me = await requireAdmin();
  const id = Number(form.get('id'));
  const role = form.get('role');
  const disabled = form.get('disabled');
  // Admin tidak bisa mengunci dirinya sendiri di luar.
  if (id === me.id) return;
  setAccess(
    getDb(),
    id,
    { ...((role === 'admin' || role === 'pembaca') && { role }), ...(disabled !== null && { disabled: disabled === '1' }) },
    new Date(),
  );
  revalidatePath('/', 'layout');
}

export async function changeRegistration(form: FormData): Promise<void> {
  await requireAdmin();
  setRegistration(getDb(), form.get('open') === '1');
  revalidatePath('/', 'layout');
}
