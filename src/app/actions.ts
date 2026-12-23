'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireAdmin, requireSession } from '@/lib/auth/guard';
import { endSession, SESSION_COOKIE } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { resumeLane } from '@/lib/jobs/lanes';
import { clearHistory, removeHistory, setChapterMark, setSaved } from '@/lib/library';
import { refreshNovel } from '@/lib/novels';
import { writeSetting } from '@/lib/settings';

const refresh = () => revalidatePath('/', 'layout');

export async function logout(): Promise<void> {
  await requireSession();
  const jar = await cookies();
  endSession(getDb(), jar.get(SESSION_COOKIE)?.value);
  jar.delete({ name: SESSION_COOKIE, path: '/', secure: true });
  redirect('/login');
}

/** Melanjutkan pengambilan setelah situs menolak. robots.txt dibaca ulang karena aturannya bisa berubah. */
export async function resumeSource(): Promise<void> {
  await requireAdmin();
  writeSetting(getDb(), 'robotsFetchedAt', '0');
  resumeLane(getDb(), 'source');
  refresh();
}

export async function updateChapterList(form: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(form.get('id'));
  if (Number.isSafeInteger(id)) refreshNovel(getDb(), id);
  refresh();
}

export async function saveToLibrary(form: FormData): Promise<void> {
  const user = await requireSession();
  setSaved(getDb(), user, Number(form.get('id')), form.get('saved') === '1', new Date());
  refresh();
}

export async function removeMark(form: FormData): Promise<void> {
  const user = await requireSession();
  setChapterMark(getDb(), user, Number(form.get('chapter')), false, 0, new Date());
  refresh();
}

export async function forgetHistory(form: FormData): Promise<void> {
  const user = await requireSession();
  const id = form.get('id');
  if (id === null) clearHistory(getDb(), user.id);
  else removeHistory(getDb(), user.id, Number(id));
  refresh();
}
