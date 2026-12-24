import { and, asc, count, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { chapterTitle, isAdmin, type Viewer } from './catalog';
import type { Db } from './db/client';
import {
  chapterBookmarks,
  chapterPages,
  chapters,
  images,
  jobs,
  novels,
  readingProgress,
  translations,
  type Kind,
} from './db/schema';
import { chapterState, neighbors, type ChapterState } from './jobs/reading';
import { getNotices, type Notice } from './notices';
import { minutesOf } from './novels';
import { canShowContent, canTranslate, missingPermit, needsReview, READER_RIGHTS } from './rights';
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

export interface ComicPage {
  hash: string;
  width: number;
  height: number;
}

export interface ChapterPage {
  chapterId: number;
  novelId: number;
  kind: Kind;
  novelTitle: string;
  hue: Hue;
  number: number;
  titleSrc: string;
  titleId: string | null;
  /** Bahasa teks asli. */
  language: string;
  source: string[] | null;
  translation: string[] | null;
  /** Halaman komik. Kosong untuk novel. */
  pages: ComicPage[];
  /** Paragraf atau halaman terakhir yang dibaca di bab ini. */
  paragraph: number;
  prev: number | null;
  next: number | null;
  prevTitle: string | null;
  nextTitle: string | null;
  /** Urutan bab ini dan jumlah seluruh bab. */
  position: number;
  total: number;
  minutes: number | null;
  sourceUrl: string | null;
  marked: boolean;
  draft: boolean;
  /** Terjemahan yang menunggu tinjauan admin. Selalu null untuk pembaca. */
  review: { id: number; version: number; allowed: boolean } | null;
  /** Izin yang kurang sehingga bab ini tidak diambil atau diterjemahkan. Selalu null untuk pembaca. */
  untranslated: string | null;
  status: ReadingStatus;
}

type Chapter = typeof chapters.$inferSelect;
type Novel = typeof novels.$inferSelect;

const EMPTY = { deferredUntil: null, error: null, notice: null };

export function getReadingStatus(db: Db, viewer: Viewer, chapterId: number, now: Date): ReadingStatus | null {
  const row = db
    .select({ chapter: chapters, novel: novels })
    .from(chapters)
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(eq(chapters.id, chapterId))
    .get();
  return row ? statusOf(db, viewer, row.chapter, row.novel, now) : null;
}

function statusOf(db: Db, viewer: Viewer, chapter: Chapter, novel: Novel, now: Date): ReadingStatus {
  const pages = db.select({ n: count() }).from(chapterPages).where(eq(chapterPages.chapterId, chapter.id)).get()!.n;
  const hasSource = chapter.paragraphsSrc !== null || pages > 0;
  if (!isAdmin(viewer)) {
    const readable = canShowContent(novel) && hasSource;
    const state = !readable ? 'terkunci' : chapter.translationState === 'terbit' ? 'diterjemahkan' : 'asli';
    return { state, hasSource: readable, ...EMPTY };
  }
  const state = chapterState(db, chapter.id);
  if (state === 'asli' || state === 'terkunci') return { state, hasSource, ...EMPTY };
  const waiting = db
    .select({ runAfter: jobs.runAfter })
    .from(jobs)
    .where(
      and(
        eq(jobs.type, 'translate_chapter'),
        eq(jobs.targetId, chapter.id),
        eq(jobs.status, 'queued'),
        gt(jobs.runAfter, now.getTime()),
      ),
    )
    .get();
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
export function getChapterPage(db: Db, viewer: Viewer, novelId: number, number: number, now: Date): ChapterPage | null {
  if (!Number.isSafeInteger(novelId) || !Number.isSafeInteger(number)) return null;
  const row = db
    .select({ novel: novels, chapter: chapters, paragraph: readingProgress.paragraph, marked: chapterBookmarks.chapterId })
    .from(chapters)
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .leftJoin(readingProgress, and(eq(readingProgress.chapterId, chapters.id), eq(readingProgress.userId, viewer.id)))
    .leftJoin(chapterBookmarks, and(eq(chapterBookmarks.chapterId, chapters.id), eq(chapterBookmarks.userId, viewer.id)))
    .where(and(eq(chapters.novelId, novelId), eq(chapters.number, number)))
    .get();
  if (!row || row.novel.deletedAt !== null) return null;
  const { novel, chapter } = row;
  const admin = isAdmin(viewer);
  if (!admin && (novel.visibility === 'draf' || chapter.visibility === 'draf')) return null;

  const readable = admin || canShowContent(novel);
  const translated = readable && (admin || chapter.translationState === 'terbit');
  const visible = and(eq(chapters.novelId, novelId), admin ? undefined : eq(chapters.visibility, 'terbit'));
  const counted = (where: ReturnType<typeof and>) => db.select({ n: count() }).from(chapters).where(where).get()!.n;
  const source = readable ? chapter.paragraphsSrc : null;
  const around = neighbors(db, chapter.id, admin);
  const status = statusOf(db, viewer, chapter, novel, now);
  const titleAt = (number: number | null) =>
    number === null
      ? null
      : (db.get<{ title: string }>(sql`select ${chapterTitle(viewer)} title from chapters c where c.novel_id = ${novelId} and c.number = ${number}`)
          ?.title ?? null);
  return {
    chapterId: chapter.id,
    novelId,
    kind: novel.kind,
    novelTitle: novel.title,
    hue: novel.hue,
    number: chapter.number,
    titleSrc: chapter.titleSrc,
    titleId: translated ? chapter.titleId : null,
    language: novel.language,
    source,
    translation: translated ? chapter.paragraphsId : null,
    pages: readable
      ? db
          .select({ hash: images.hash, width: images.width, height: images.height })
          .from(chapterPages)
          .innerJoin(images, eq(images.id, chapterPages.imageId))
          .where(eq(chapterPages.chapterId, chapter.id))
          .orderBy(asc(chapterPages.position))
          .all()
      : [],
    paragraph: row.paragraph ?? 0,
    ...around,
    prevTitle: titleAt(around.prev),
    nextTitle: titleAt(around.next),
    position: counted(and(visible, lt(chapters.number, chapter.number))) + 1,
    total: counted(visible),
    minutes: source ? minutesOf(source.reduce((sum, p) => sum + p.length, 0)) : null,
    sourceUrl: chapter.url,
    marked: row.marked !== null,
    draft: chapter.visibility === 'draf' || novel.visibility === 'draf',
    review: admin && chapter.translationState === 'tinjau' && needsReview(novel) ? latestReview(db, chapter.id, canTranslate(novel)) : null,
    untranslated: admin ? permitGap(novel, status.state) : null,
    status,
  };
}

/** Hanya untuk bab yang memang tertahan: isinya terkunci, atau tampil dalam bahasa asli yang bukan Indonesia. */
const permitGap = (novel: Novel, state: ChapterState): string | null =>
  state === 'terkunci' || (state === 'asli' && novel.kind === 'novel' && novel.language !== 'id') ? missingPermit(novel) : null;

const latestReview = (db: Db, chapterId: number, allowed: boolean): ChapterPage['review'] => {
  const row = db
    .select({ id: translations.id, version: translations.version })
    .from(translations)
    .where(and(eq(translations.chapterId, chapterId), eq(translations.state, 'tinjau')))
    .orderBy(desc(translations.version))
    .limit(1)
    .get();
  return row ? { ...row, allowed } : null;
};

/** Gambar milik karya yang boleh dilihat: sampul karya yang terlihat, atau halaman bab yang boleh dibaca. */
export const canSeeImage = (db: Db, viewer: Viewer, hash: string): boolean =>
  isAdmin(viewer)
    ? db.select({ id: images.id }).from(images).where(eq(images.hash, hash)).get() !== undefined
    : db.get(sql`select 1 from images i where i.hash = ${hash} and (
        exists (select 1 from novels n where n.cover_id = i.id and n.visibility = 'terbit' and n.deleted_at is null)
        or exists (select 1 from chapter_pages cp join chapters c on c.id = cp.chapter_id join novels n on n.id = c.novel_id
          where cp.image_id = i.id and c.visibility = 'terbit' and n.visibility = 'terbit' and n.deleted_at is null
          and n.rights in ${READER_RIGHTS}))`) !== undefined;
