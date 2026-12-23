'use server';

import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { resumeLane } from '@/lib/jobs/lanes';
import { refreshNovel } from '@/lib/novels';
import { writeSetting } from '@/lib/settings';

/** Melanjutkan pengambilan setelah situs menolak. robots.txt dibaca ulang karena aturannya bisa berubah. */
export async function resumeSource(): Promise<void> {
  await requireSession();
  writeSetting(getDb(), 'robotsFetchedAt', '0');
  resumeLane(getDb(), 'source');
  revalidatePath('/', 'layout');
}

export async function updateChapterList(form: FormData): Promise<void> {
  await requireSession();
  const id = Number(form.get('id'));
  if (Number.isSafeInteger(id)) refreshNovel(getDb(), id);
  revalidatePath(`/novel/${id}`);
}
