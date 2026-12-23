import { eq } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import { chapters, readingProgress } from './db/schema';

const find = (db: Db, chapterId: number) =>
  db
    .select({ novelId: chapters.novelId, paragraphs: chapters.paragraphsSrc })
    .from(chapters)
    .where(eq(chapters.id, chapterId))
    .get();

function write(db: Db, novelId: number, chapterId: number, paragraph: number, now: Date): void {
  const value = { chapterId, paragraph, updatedAt: now.getTime() };
  db.insert(readingProgress)
    .values({ novelId, ...value })
    .onConflictDoUpdate({ target: readingProgress.novelId, set: value })
    .run();
}

/** Menandai bab sebagai bacaan terakhir. Kalau babnya sama, posisi di dalamnya dijaga. */
export function startReading(db: Db, chapterId: number, now: Date): void {
  writeTx(db, () => {
    const chapter = find(db, chapterId);
    if (!chapter) return;
    const last = db.select().from(readingProgress).where(eq(readingProgress.novelId, chapter.novelId)).get();
    write(db, chapter.novelId, chapterId, last?.chapterId === chapterId ? last.paragraph : 0, now);
  });
}

/** false kalau bab atau nomor paragrafnya tidak ada. */
export function saveProgress(db: Db, chapterId: number, paragraph: number, now: Date): boolean {
  const chapter = find(db, chapterId);
  if (!chapter || !Number.isInteger(paragraph) || paragraph < 0) return false;
  if (paragraph >= (chapter.paragraphs?.length ?? 0)) return false;
  write(db, chapter.novelId, chapterId, paragraph, now);
  return true;
}
