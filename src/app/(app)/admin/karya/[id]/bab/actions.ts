'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { chapters } from '@/lib/db/schema';
import { arrangePages, deleteChapter, saveChapter, setChapterVisibility } from '@/lib/works';

const refresh = () => revalidatePath('/', 'layout');
const first = (errors: Record<string, string>): string => Object.values(errors)[0] ?? 'Belum tersimpan.';
const fields = (form: FormData) => ({
  number: form.get('number'),
  title: String(form.get('title') ?? ''),
  text: String(form.get('text') ?? ''),
});

export async function addChapter(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = saveChapter(getDb(), Number(form.get('work')), null, fields(form), new Date());
  if ('errors' in result) return { error: first(result.errors) };
  refresh();
  return { ok: 'Bab tersimpan sebagai draf.' };
}

export async function editChapter(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = saveChapter(getDb(), Number(form.get('work')), Number(form.get('chapter')), fields(form), new Date());
  if ('errors' in result) return { error: first(result.errors) };
  refresh();
  return { ok: 'Tersimpan.' };
}

export async function changeChapters(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const db = getDb();
  const to = form.get('to');
  const ids =
    to === 'semua'
      ? db
          .select({ id: chapters.id })
          .from(chapters)
          .where(and(eq(chapters.novelId, Number(form.get('work'))), eq(chapters.visibility, 'draf')))
          .all()
          .map((c) => c.id)
      : form.getAll('chapter').map(Number);
  if (ids.length === 0) return { error: to === 'semua' ? 'Tidak ada bab draf.' : 'Centang dulu babnya.' };
  const visibility = to === 'draf' ? 'draf' : 'terbit';
  const { changed, empty } = setChapterVisibility(db, ids, visibility, new Date());
  refresh();
  const done = `${changed} bab ${visibility === 'terbit' ? 'diterbitkan' : 'dijadikan draf'}.`;
  return empty > 0 ? { error: `${done} ${empty} bab dilewati karena belum ada isinya.` } : { ok: done };
}

export async function removeChapter(form: FormData): Promise<void> {
  await requireAdmin();
  deleteChapter(getDb(), Number(form.get('chapter')));
  refresh();
  redirect(`/admin/karya/${Number(form.get('work'))}/bab`);
}

/** Urutan halaman komik. Halaman yang tidak dikirim dihapus dari bab. */
export async function savePages(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  arrangePages(getDb(), Number(form.get('chapter')), form.getAll('page').map(Number));
  refresh();
  return { ok: 'Susunan halaman tersimpan.' };
}
