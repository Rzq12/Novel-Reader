import type { SessionUser } from './auth/users';
import { getDb, type Db } from './db/client';
import { canOpenChapter } from './library';
import { getReadingStatus } from './reading-page';

export type ChapterRoute = { params: Promise<{ id: string }> };

export const notFoundResponse = (what: string): Response => Response.json({ error: `${what} tidak ditemukan.` }, { status: 404 });

/** Menjalankan tindakan pada bab, lalu menjawab dengan statusnya. Pemanggil sudah memeriksa sesi. */
export async function chapterResponse(
  user: SessionUser,
  { params }: ChapterRoute,
  act?: (db: Db, id: number) => void,
): Promise<Response> {
  const db = getDb();
  const id = Number((await params).id);
  if (!canOpenChapter(db, user, id)) return notFoundResponse('Bab');
  act?.(db, id);
  return Response.json(getReadingStatus(db, user, id, new Date()));
}
