import { and, asc, desc, eq, gt, inArray, isNull, lt, notInArray, sql } from 'drizzle-orm';
import { writeTx, type Db } from '../db/client';
import { chapters, jobs } from '../db/schema';
import { getSettings } from '../settings';
import { enqueue, isActive } from './queue';

export type ChapterState = 'belum_diambil' | 'antre' | 'diterjemahkan' | 'gagal';

const OPENED = 0;
const AHEAD = 1;
const LEFTOVER = 2;

const slim = {
  id: chapters.id,
  novelId: chapters.novelId,
  number: chapters.number,
  hasSource: sql<number>`${chapters.paragraphsSrc} is not null`,
  translated: sql<number>`${chapters.paragraphsId} is not null`,
  fetchError: chapters.fetchError,
  translateError: chapters.translateError,
};
const byId = (db: Db, id: number) => db.select(slim).from(chapters).where(eq(chapters.id, id)).get();

/** Dipanggil saat pemilik membuka bab: bab itu dan beberapa bab di depannya masuk antrean. */
export function openChapter(db: Db, chapterId: number): void {
  writeTx(db, () => {
    const opened = byId(db, chapterId);
    if (!opened) return;
    const ahead = db
      .select(slim)
      .from(chapters)
      .where(and(eq(chapters.novelId, opened.novelId), gt(chapters.number, opened.number)))
      .orderBy(asc(chapters.number))
      .limit(getSettings(db).windowSize)
      .all();
    const waiting = and(eq(jobs.status, 'queued'), inArray(jobs.type, ['fetch_chapter', 'translate_chapter']));
    // Bab yang hanya disiapkan tetapi tidak jadi didekati dibatalkan, supaya melihat-lihat tidak menghabiskan kuota.
    const near = [opened, ...ahead].map((c) => c.id);
    db.delete(jobs)
      .where(and(waiting, eq(jobs.priority, AHEAD), isNull(jobs.quotaDate), notInArray(jobs.targetId, near)))
      .run();
    db.update(jobs).set({ priority: LEFTOVER }).where(waiting).run();
    for (const chapter of [opened, ...ahead]) {
      // Bab yang gagal hanya diulang lewat tombol, supaya kuota tidak habis diam-diam.
      if (chapter.translated || chapter.fetchError || chapter.translateError) continue;
      queueChapter(db, chapter, chapter.id === opened.id ? OPENED : AHEAD);
    }
  });
}

export function retryChapter(db: Db, chapterId: number): void {
  writeTx(db, () => {
    const chapter = byId(db, chapterId);
    if (!chapter || chapter.translated) return;
    db.update(chapters).set({ fetchError: null, translateError: null }).where(eq(chapters.id, chapterId)).run();
    queueChapter(db, chapter, OPENED);
  });
}

function queueChapter(db: Db, chapter: { id: number; hasSource: number }, priority: number): void {
  if (!chapter.hasSource) enqueue(db, { type: 'fetch_chapter', targetId: chapter.id, priority });
  enqueue(db, { type: 'translate_chapter', targetId: chapter.id, priority });
}

/** Nomor bab sebelum dan sesudah, menurut bab yang memang ada. */
export function neighbors(db: Db, chapterId: number): { prev: number | null; next: number | null } {
  const chapter = byId(db, chapterId);
  if (!chapter) return { prev: null, next: null };
  const pick = (side: 'prev' | 'next') =>
    db
      .select({ number: chapters.number })
      .from(chapters)
      .where(
        and(
          eq(chapters.novelId, chapter.novelId),
          side === 'prev' ? lt(chapters.number, chapter.number) : gt(chapters.number, chapter.number),
        ),
      )
      .orderBy(side === 'prev' ? desc(chapters.number) : asc(chapters.number))
      .limit(1)
      .get()?.number ?? null;
  return { prev: pick('prev'), next: pick('next') };
}

export function chapterState(db: Db, chapterId: number): ChapterState {
  const chapter = byId(db, chapterId);
  if (chapter?.translated) return 'diterjemahkan';
  if (chapter?.fetchError || chapter?.translateError) return 'gagal';
  const active = db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(inArray(jobs.type, ['fetch_chapter', 'translate_chapter']), eq(jobs.targetId, chapterId), isActive))
    .get();
  return active ? 'antre' : 'belum_diambil';
}
