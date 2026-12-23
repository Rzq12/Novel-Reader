import { and, eq, gt } from 'drizzle-orm';
import type { Db } from './db/client';
import { chapters, jobs, novels, readingProgress } from './db/schema';
import { chapterState, neighbors, type ChapterState } from './jobs/reading';
import { getNotices, type Notice } from './notices';
import type { Hue } from './theme';

export interface ReadingStatus {
  state: ChapterState;
  hasSource: boolean;
  /** Batas harian tercapai: waktu terjemahan dilanjutkan. */
  deferredUntil: number | null;
  error: string | null;
  /** Hal yang menahan bab ini, misalnya API key belum diisi. */
  notice: Notice | null;
}

export interface ChapterPage {
  chapterId: number;
  novelId: number;
  novelTitle: string;
  hue: Hue;
  number: number;
  titleSrc: string;
  titleId: string | null;
  source: string[] | null;
  translation: string[] | null;
  /** Paragraf terakhir yang dibaca di bab ini. */
  paragraph: number;
  prev: number | null;
  next: number | null;
  status: ReadingStatus;
}

export function getReadingStatus(db: Db, chapterId: number, now: Date): ReadingStatus | null {
  const chapter = db.select().from(chapters).where(eq(chapters.id, chapterId)).get();
  if (!chapter) return null;
  const hasSource = chapter.paragraphsSrc !== null;
  const waiting = db
    .select({ runAfter: jobs.runAfter })
    .from(jobs)
    .where(
      and(
        eq(jobs.type, 'translate_chapter'),
        eq(jobs.targetId, chapterId),
        eq(jobs.status, 'queued'),
        gt(jobs.runAfter, now.getTime()),
      ),
    )
    .get();
  const state = chapterState(db, chapterId);
  const lane = hasSource ? 'ai' : 'source';
  const held = state === 'antre' || state === 'belum_diambil';
  return {
    state,
    hasSource,
    deferredUntil: held && hasSource ? (waiting?.runAfter ?? null) : null,
    error: chapter.fetchError ?? chapter.translateError,
    notice: held ? (getNotices(db, now).find((n) => n.lane === lane) ?? null) : null,
  };
}

/** Data halaman baca. Hanya membaca: antrean dan posisi baru berubah lewat POST /open. */
export function getChapterPage(db: Db, novelId: number, number: number, now: Date): ChapterPage | null {
  const row = db
    .select({ novel: novels, chapter: chapters, progress: readingProgress })
    .from(chapters)
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .leftJoin(readingProgress, eq(readingProgress.chapterId, chapters.id))
    .where(and(eq(chapters.novelId, novelId), eq(chapters.number, number)))
    .get();
  if (!row) return null;
  const { novel, chapter, progress } = row;
  return {
    chapterId: chapter.id,
    novelId,
    novelTitle: novel.title,
    hue: novel.hue,
    number: chapter.number,
    titleSrc: chapter.titleSrc,
    titleId: chapter.titleId,
    source: chapter.paragraphsSrc,
    translation: chapter.paragraphsId,
    paragraph: progress?.paragraph ?? 0,
    ...neighbors(db, chapter.id),
    status: getReadingStatus(db, chapter.id, now)!,
  };
}
