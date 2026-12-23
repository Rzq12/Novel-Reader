import { and, asc, count, desc, eq, inArray, lt, min, sql } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import { chapters, jobs, novels, readingProgress } from './db/schema';
import { enqueue, isActive } from './jobs/queue';
import type { ChapterState } from './jobs/reading';
import { normalizeNovelUrl } from './sources/hangulplanet/url';
import { HUE_NAMES, type Hue } from './theme';

export const CHAPTERS_PER_PAGE = 100;

interface NovelSummary {
  id: number;
  title: string;
  hue: Hue;
  notice: string | null;
  /** Daftar bab sedang diambil. */
  loading: boolean;
  total: number;
  /** Bab yang terakhir dibaca, atau bab pertama. */
  current: { number: number } | null;
  started: boolean;
}
export type ShelfItem = NovelSummary;
export interface NovelPage extends NovelSummary {
  synopsis: string;
  page: number;
  pages: number;
  chapters: { number: number; title: string; state: ChapterState }[];
}

export function addNovel(db: Db, input: string): { id: number } | { error: string } {
  const sourceUrl = normalizeNovelUrl(input);
  if (!sourceUrl) return { error: 'Tautan ini bukan halaman novel HangulPlanet.' };
  return writeTx(db, () => {
    const existing = db.select({ id: novels.id }).from(novels).where(eq(novels.sourceUrl, sourceUrl)).get();
    if (existing) return existing;
    const words = sourceUrl.split('/').at(-1)!.replaceAll('-', ' ');
    const { id } = db
      .insert(novels)
      .values({
        title: words.charAt(0).toUpperCase() + words.slice(1),
        synopsis: '',
        sourceType: 'hangulplanet',
        sourceUrl,
        hue: leastUsedHue(db),
        createdAt: Date.now(),
      })
      .returning({ id: novels.id })
      .get();
    refreshNovel(db, id);
    return { id };
  });
}

export const refreshNovel = (db: Db, id: number): void =>
  void enqueue(db, { type: 'refresh_novel', targetId: id, priority: 1 });

function leastUsedHue(db: Db): Hue {
  const used = new Map(
    db.select({ hue: novels.hue, n: count() }).from(novels).groupBy(novels.hue).all().map((r) => [r.hue, r.n]),
  );
  return HUE_NAMES.reduce((best, hue) => ((used.get(hue) ?? 0) < (used.get(best) ?? 0) ? hue : best));
}

const summaries = (db: Db) =>
  db
    .select({
      id: novels.id,
      title: novels.title,
      synopsis: novels.synopsis,
      hue: novels.hue,
      notice: novels.notice,
      total: count(chapters.id),
      first: min(chapters.number),
      readId: readingProgress.chapterId,
      loading: sql<number>`exists (
        select 1 from ${jobs} where ${jobs.type} = 'refresh_novel' and ${jobs.targetId} = ${novels.id}
        and ${jobs.status} in ('queued', 'running'))`,
    })
    .from(novels)
    .leftJoin(chapters, eq(chapters.novelId, novels.id))
    .leftJoin(readingProgress, eq(readingProgress.novelId, novels.id))
    .groupBy(novels.id)
    .orderBy(desc(sql`coalesce(${readingProgress.updatedAt}, 0)`), desc(novels.id));

type Summary = ReturnType<ReturnType<typeof summaries>['all']>[number];

function toItem(db: Db, row: Summary): NovelSummary {
  const read = row.readId
    ? db.select({ number: chapters.number }).from(chapters).where(eq(chapters.id, row.readId)).get()
    : undefined;
  return {
    id: row.id,
    title: row.title,
    hue: row.hue,
    notice: row.notice,
    loading: row.loading === 1,
    total: row.total,
    current: read ?? (row.first === null ? null : { number: row.first }),
    started: read !== undefined,
  };
}

export const listShelf = (db: Db): ShelfItem[] => summaries(db).all().map((row) => toItem(db, row));

export function getNovelPage(db: Db, id: number, wanted?: number): NovelPage | null {
  const row = summaries(db)
    .all()
    .find((r) => r.id === id);
  if (!row) return null;
  const item = toItem(db, row);
  const pages = Math.max(1, Math.ceil(item.total / CHAPTERS_PER_PAGE));
  const before = item.current
    ? db
        .select({ n: count() })
        .from(chapters)
        .where(and(eq(chapters.novelId, id), lt(chapters.number, item.current.number)))
        .get()!.n
    : 0;
  const page = Math.min(pages, Math.max(1, wanted ?? Math.floor(before / CHAPTERS_PER_PAGE) + 1));
  const list = db
    .select({
      id: chapters.id,
      number: chapters.number,
      titleSrc: chapters.titleSrc,
      titleId: chapters.titleId,
      translated: sql<number>`${chapters.paragraphsId} is not null`,
      failed: sql<number>`coalesce(${chapters.fetchError}, ${chapters.translateError}) is not null`,
    })
    .from(chapters)
    .where(eq(chapters.novelId, id))
    .orderBy(asc(chapters.number))
    .limit(CHAPTERS_PER_PAGE)
    .offset((page - 1) * CHAPTERS_PER_PAGE)
    .all();
  const queued = new Set(
    db
      .select({ id: jobs.targetId })
      .from(jobs)
      .where(and(inArray(jobs.type, ['fetch_chapter', 'translate_chapter']), isActive))
      .all()
      .map((r) => r.id),
  );
  const stateOf = (c: (typeof list)[number]): ChapterState =>
    c.translated ? 'diterjemahkan' : c.failed ? 'gagal' : queued.has(c.id) ? 'antre' : 'belum_diambil';
  return {
    ...item,
    synopsis: row.synopsis,
    page,
    pages,
    chapters: list.map((c) => ({ number: c.number, title: c.titleId ?? c.titleSrc, state: stateOf(c) })),
  };
}
