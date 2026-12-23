import { and, eq, sql } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import { chapters, readingHistory, readingProgress } from './db/schema';
import { wibDate } from './time';

/** Jeda yang lebih lama dari ini dianggap berhenti membaca, jadi tidak dihitung sebagai waktu baca. */
const IDLE = 5 * 60_000;

const find = (db: Db, chapterId: number) =>
  db
    .select({
      novelId: chapters.novelId,
      /** Jumlah paragraf, atau jumlah halaman untuk komik. */
      size: sql<number>`coalesce(nullif((select count(*) from chapter_pages cp where cp.chapter_id = ${chapters}.id), 0), json_array_length(${chapters.paragraphsSrc}), 0)`,
    })
    .from(chapters)
    .where(eq(chapters.id, chapterId))
    .get();

function write(
  db: Db,
  key: { userId: number; novelId: number; chapterId: number },
  value: { paragraph: number; finished: boolean },
  now: Date,
): void {
  const at = now.getTime();
  const set = { chapterId: key.chapterId, ...value, updatedAt: at };
  db.insert(readingProgress)
    .values({ userId: key.userId, novelId: key.novelId, ...set })
    .onConflictDoUpdate({ target: [readingProgress.userId, readingProgress.novelId], set })
    .run();
  db.insert(readingHistory)
    .values({ ...key, day: wibDate(now), openedAt: at, lastAt: at })
    .onConflictDoUpdate({
      target: [readingHistory.userId, readingHistory.chapterId, readingHistory.day],
      set: {
        seconds: sql`${readingHistory.seconds} + iif(${at} - ${readingHistory.lastAt} between 0 and ${IDLE}, (${at} - ${readingHistory.lastAt}) / 1000, 0)`,
        lastAt: at,
      },
    })
    .run();
}

const lastRead = (db: Db, userId: number, novelId: number) =>
  db
    .select()
    .from(readingProgress)
    .where(and(eq(readingProgress.userId, userId), eq(readingProgress.novelId, novelId)))
    .get();

/** Menandai bab sebagai bacaan terakhir. Kalau babnya sama, posisi di dalamnya dijaga. */
export function startReading(db: Db, userId: number, chapterId: number, now: Date): void {
  writeTx(db, () => {
    const chapter = find(db, chapterId);
    if (!chapter) return;
    const last = lastRead(db, userId, chapter.novelId);
    const same = last?.chapterId === chapterId;
    const value = { paragraph: same ? last.paragraph : 0, finished: same && last.finished };
    write(db, { userId, novelId: chapter.novelId, chapterId }, value, now);
  });
}

/** false kalau bab atau nomor paragrafnya tidak ada. Bab yang sudah tamat tetap tamat walau digulir ke atas. */
export function saveProgress(
  db: Db,
  userId: number,
  chapterId: number,
  paragraph: number,
  now: Date,
  finished = false,
): boolean {
  const chapter = find(db, chapterId);
  if (!chapter || !Number.isInteger(paragraph) || paragraph < 0 || paragraph >= chapter.size) return false;
  writeTx(db, () => {
    const last = lastRead(db, userId, chapter.novelId);
    const value = { paragraph, finished: finished || (last?.chapterId === chapterId && last.finished) };
    write(db, { userId, novelId: chapter.novelId, chapterId }, value, now);
  });
  return true;
}
