import { notFoundResponse } from '@/lib/api';
import { requireApiSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { chapterOptions } from '@/lib/novels';

/** Semua nomor dan judul bab, dimuat saat pemilih bab dibuka. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  const id = Number((await params).id);
  const chapters = Number.isSafeInteger(id) ? chapterOptions(getDb(), user, id) : [];
  return chapters.length > 0 ? Response.json({ chapters }) : notFoundResponse('Karya');
}
