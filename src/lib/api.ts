import { requireApiSession } from './auth/guard';
import { getDb, type Db } from './db/client';
import { getReadingStatus } from './reading-page';

export type ChapterRoute = { params: Promise<{ id: string }> };

/** Menjalankan tindakan pada bab, lalu menjawab dengan statusnya. Pemanggil sudah memeriksa sesi. */
export async function chapterResponse({ params }: ChapterRoute, act?: (db: Db, id: number) => void): Promise<Response> {
  const db = getDb();
  const id = Number((await params).id);
  if (getReadingStatus(db, id, new Date()) === null) return Response.json({ error: 'Bab tidak ditemukan.' }, { status: 404 });
  act?.(db, id);
  return Response.json(getReadingStatus(db, id, new Date()));
}

export { requireApiSession };
