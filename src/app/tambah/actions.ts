'use server';

import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { addNovel } from '@/lib/novels';

export interface AddState {
  error: string;
  url: string;
}

export async function submitNovel(_: AddState | null, form: FormData): Promise<AddState> {
  await requireSession();
  const url = String(form.get('url') ?? '');
  const result = addNovel(getDb(), url);
  if ('error' in result) return { error: result.error, url };
  redirect(`/novel/${result.id}`);
}
