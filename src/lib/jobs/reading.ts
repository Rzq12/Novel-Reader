import { and, asc, desc, eq, gt, inArray, isNull, lt, notInArray, sql } from 'drizzle-orm';
import { writeTx, type Db } from '../db/client';
import { chapters, jobs, novels } from '../db/schema';
import { canTranslate, canUseContent } from '../rights';
import { getSettings } from '../settings';
import { enqueue, isActive } from './queue';

/**
 * `asli`: teksnya ada dan memang tidak diterjemahkan. `terkunci`: isinya tidak tersedia di sini,
 * biasanya karena izinnya belum dicatat, jadi pembaca diarahkan ke situs sumbernya.
 */
export type ChapterState = 'belum_diambil' | 'antre' | 'diterjemahkan' | 'gagal' | 'asli' | 'terkunci';

const OPENED = 0;
const AHEAD = 1;
const LEFTOVER = 2;

const slim = {
  id: chapters.id,
  novelId: chapters.novelId,
  number: chapters.number,
  url: chapters.url,
  hasSource: sql<number>`(${chapters.paragraphsSrc} is not null or exists (select 1 from chapter_pages cp where cp.chapter_id = ${chapters}.id))`,
  translated: sql<number>`${chapters.paragraphsId} is not null`,
  fetchError: chapters.fetchError,
  translateError: chapters.translateError,
  rights: novels.rights,
  allowTranslation: novels.allowTranslation,
  language: novels.language,
  kind: novels.kind,
};
const select = (db: Db) => db.select(slim).from(chapters).innerJoin(novels, eq(novels.id, chapters.novelId));
const byId = (db: Db, id: number) => select(db).where(eq(chapters.id, id)).get();
type Slim = NonNullable<ReturnType<typeof byId>>;

const fetchable = (c: Slim) => !c.hasSource && c.url !== null && canUseContent(c);
const translatable = (c: Slim) => c.kind === 'novel' && canTranslate(c) && (c.hasSource === 1 || fetchable(c));

/** Dipanggil saat admin membuka bab: bab itu dan beberapa bab di depannya masuk antrean, sejauh izinnya ada. */
export function openChapter(db: Db, chapterId: number): void {
  writeTx(db, () => {
    const opened = byId(db, chapterId);
    if (!opened) return;
    const ahead = select(db)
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

function queueChapter(db: Db, chapter: Slim, priority: number): void {
  if (fetchable(chapter)) enqueue(db, { type: 'fetch_chapter', targetId: chapter.id, priority });
  if (translatable(chapter)) enqueue(db, { type: 'translate_chapter', targetId: chapter.id, priority });
}

/** Nomor bab sebelum dan sesudah, menurut bab yang memang ada. Draf dilewati kecuali diminta. */
export function neighbors(db: Db, chapterId: number, drafts = true): { prev: number | null; next: number | null } {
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
          drafts ? undefined : eq(chapters.visibility, 'terbit'),
        ),
      )
      .orderBy(side === 'prev' ? desc(chapters.number) : asc(chapters.number))
      .limit(1)
      .get()?.number ?? null;
  return { prev: pick('prev'), next: pick('next') };
}

/** Status bab dari sisi admin. */
export function chapterState(db: Db, chapterId: number): ChapterState {
  const chapter = byId(db, chapterId);
  if (!chapter) return 'belum_diambil';
  return stateOf(chapter, () => hasActiveJob(db, chapterId));
}

export function stateOf(
  c: Pick<Slim, 'translated' | 'hasSource' | 'fetchError' | 'translateError' | 'url' | 'rights' | 'allowTranslation' | 'language' | 'kind'>,
  active: () => boolean,
): ChapterState {
  if (c.translated) return 'diterjemahkan';
  if (c.hasSource && !(c.kind === 'novel' && canTranslate(c))) return 'asli';
  if (!c.hasSource && !(c.url !== null && canUseContent(c))) return 'terkunci';
  if (c.fetchError || c.translateError) return 'gagal';
  return active() ? 'antre' : 'belum_diambil';
}

const hasActiveJob = (db: Db, chapterId: number): boolean =>
  db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(inArray(jobs.type, ['fetch_chapter', 'translate_chapter']), eq(jobs.targetId, chapterId), isActive))
    .get() !== undefined;
