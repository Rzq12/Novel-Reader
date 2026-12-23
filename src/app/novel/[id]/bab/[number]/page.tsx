import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { Reader } from '@/components/reader/reader';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { PREFS_COOKIE, readPrefs } from '@/lib/prefs';
import { getChapterPage } from '@/lib/reading-page';

interface Props {
  params: Promise<{ id: string; number: string }>;
}

async function load({ params }: Props) {
  await requireSession();
  const { id, number } = await params;
  return getChapterPage(getDb(), Number(id), Number(number), new Date());
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await load(props);
  return { title: page ? `Bab ${page.number}, ${page.novelTitle}` : 'Bab tidak ditemukan' };
}

export default async function ReadingPage(props: Props) {
  await requireSession();
  const page = await load(props);
  if (!page) notFound();
  const prefs = readPrefs((await cookies()).get(PREFS_COOKIE)?.value);
  return <Reader key={page.chapterId} page={page} prefs={prefs} />;
}
