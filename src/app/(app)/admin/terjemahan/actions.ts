'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import type { Outcome } from '@/components/admin/action-form';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { chapters, novels } from '@/lib/db/schema';
import { MAX_CHAPTER_CHARS, toParagraphs } from '@/lib/manuscript';
import { canTranslate, NO_TRANSLATION } from '@/lib/rights';
import { addTranslation, publishTranslation, rejectTranslation, requestTranslation } from '@/lib/translations';

const refresh = () => revalidatePath('/', 'layout');

export async function approveVersion(_: Outcome, form: FormData): Promise<Outcome> {
  const user = await requireAdmin();
  const result = publishTranslation(getDb(), Number(form.get('id')), user.id, new Date());
  refresh();
  return 'error' in result ? result : { ok: 'Versi ini sekarang dipakai.' };
}

/** Tombol setuju di halaman baca. Hasilnya langsung terlihat dari hilangnya keterangan tinjauan. */
export async function approveTranslation(form: FormData): Promise<void> {
  const user = await requireAdmin();
  publishTranslation(getDb(), Number(form.get('id')), user.id, new Date());
  refresh();
}

export async function rejectVersion(_: Outcome, form: FormData): Promise<Outcome> {
  const user = await requireAdmin();
  const result = rejectTranslation(getDb(), Number(form.get('id')), user.id, String(form.get('note') ?? ''), new Date());
  refresh();
  return 'error' in result ? result : { ok: 'Versi ini ditolak.' };
}

export async function translateAgain(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const result = requestTranslation(getDb(), Number(form.get('chapter')));
  refresh();
  return 'error' in result ? result : { ok: 'Masuk antrean terjemahan.' };
}

export async function saveManual(_: Outcome, form: FormData): Promise<Outcome> {
  await requireAdmin();
  const db = getDb();
  const chapterId = Number(form.get('chapter'));
  const row = db.select({ novel: novels, source: chapters.paragraphsSrc }).from(chapters).innerJoin(novels, eq(novels.id, chapters.novelId)).where(eq(chapters.id, chapterId)).get();
  if (!row?.source) return { error: 'Teks asli bab ini belum ada.' };
  if (!canTranslate(row.novel)) return { error: NO_TRANSLATION };
  const title = String(form.get('title') ?? '').trim().slice(0, 300);
  const paragraphs = toParagraphs(String(form.get('text') ?? '').slice(0, MAX_CHAPTER_CHARS));
  if (!title || paragraphs.length === 0) return { error: 'Judul dan isi terjemahan tidak boleh kosong.' };
  addTranslation(db, chapterId, { title, paragraphs, provider: 'manual', model: null }, new Date());
  refresh();
  return { ok: 'Tersimpan sebagai versi baru, menunggu persetujuan.' };
}
