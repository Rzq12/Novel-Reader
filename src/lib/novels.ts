import { eq, sql } from 'drizzle-orm';
import { chapterTitle, getWork, isAdmin, visibleChapter, type Viewer, type WorkCard } from './catalog';
import type { Db } from './db/client';
import { contentSources, novels, type TranslationState } from './db/schema';
import { enqueue } from './jobs/queue';
import { stateOf, type ChapterState } from './jobs/reading';
import { canShowContent, needsReview } from './rights';

export const CHAPTERS_PER_PAGE = 100;

export interface ChapterRow {
  id: number;
  number: number;
  title: string;
  state: ChapterState;
  /** Dibaca sampai habis, sedang dibaca, atau belum. */
  reading: 'selesai' | 'sekarang' | 'belum';
  /** Perkiraan menit baca. Kosong kalau teksnya belum ada. */
  minutes: number | null;
  pages: number;
  /** Terakhir dibuka oleh pengguna ini. */
  readAt: number | null;
  publishedAt: number | null;
  draft: boolean;
  review: boolean;
}

export interface NovelPage extends WorkCard {
  titleAlt: string | null;
  titleOriginal: string | null;
  publisher: string | null;
  language: string;
  releaseYear: number | null;
  license: string;
  artists: string[];
  tags: { slug: string; name: string }[];
  genreLinks: { slug: string; name: string }[];
  source: { name: string; url: string | null } | null;
  updatedAt: number;
  draft: boolean;
  /** Isi babnya boleh dibaca di sini. Kalau tidak, bab hanya menautkan ke sumbernya. */
  readable: boolean;
}

export const refreshNovel = (db: Db, id: number): void =>
  void enqueue(db, { type: 'refresh_novel', targetId: id, priority: 1 });

export function getNovelPage(db: Db, viewer: Viewer, id: number): NovelPage | null {
  const card = getWork(db, viewer, id);
  if (!card) return null;
  const { novel, source } = db
    .select({ novel: novels, source: contentSources })
    .from(novels)
    .leftJoin(contentSources, eq(contentSources.id, novels.sourceId))
    .where(eq(novels.id, id))
    .get()!;
  const terms = (table: 'genres' | 'tags', link: 'novel_genres' | 'novel_tags', key: 'genre_id' | 'tag_id') =>
    db.all<{ slug: string; name: string }>(sql`select t.slug, t.name from ${sql.raw(table)} t
      join ${sql.raw(link)} l on l.${sql.raw(key)} = t.id where l.novel_id = ${id} order by t.name`);
  return {
    ...card,
    titleAlt: novel.titleAlt,
    titleOriginal: novel.titleOriginal,
    publisher: novel.publisher,
    language: novel.language,
    releaseYear: novel.releaseYear,
    license: novel.license,
    artists: db
      .all<{ name: string }>(sql`select p.name from people p join novel_people np on np.person_id = p.id
        where np.novel_id = ${id} and np.role = 'ilustrator' order by p.name`)
      .map((p) => p.name),
    tags: terms('tags', 'novel_tags', 'tag_id'),
    genreLinks: terms('genres', 'novel_genres', 'genre_id'),
    source: source && { name: source.name, url: novel.sourceUrl },
    updatedAt: novel.updatedAt,
    draft: novel.visibility === 'draf',
    readable: isAdmin(viewer) || canShowContent(novel),
  };
}

export interface ChapterList {
  page: number;
  pages: number;
  chapters: ChapterRow[];
}

interface Raw {
  id: number;
  number: number;
  title: string;
  url: string | null;
  hasText: number;
  size: number | null;
  pages: number;
  translated: number;
  translationState: TranslationState | null;
  fetchError: string | null;
  translateError: string | null;
  publishedAt: number | null;
  visibility: string;
  active: number;
  openedAt: number | null;
}

/** Karakter per menit: sekitar 200 kata, rata-rata 6 karakter per kata termasuk spasi. */
export const PER_MINUTE = 1200;
export const minutesOf = (characters: number | null): number | null =>
  characters === null ? null : Math.max(1, Math.round(characters / PER_MINUTE));

/** Satu halaman daftar bab. Tanpa `wanted`, dibuka di halaman yang memuat bacaan terakhir. */
export function listChapters(
  db: Db,
  viewer: Viewer,
  work: NovelPage,
  { wanted, newest = false, around }: { wanted?: number; newest?: boolean; around?: number } = {},
): ChapterList {
  const { language, rights, kind } = work;
  const visible = visibleChapter(viewer);
  const pages = Math.max(1, Math.ceil(work.total / CHAPTERS_PER_PAGE));
  const current = work.current?.number ?? 0;
  const before = db.get<{ n: number }>(sql`select count(*) n from chapters c where c.novel_id = ${work.id} and ${visible}
    and ${newest ? sql`c.number > ${current}` : sql`c.number < ${current}`}`).n;
  const page = Math.min(pages, Math.max(1, wanted ?? Math.floor(before / CHAPTERS_PER_PAGE) + 1));
  const rows = db.all<Raw>(sql`
    select c.id, c.number, ${chapterTitle(viewer)} title, c.url, c.paragraphs_src is not null hasText,
      length(c.paragraphs_src) size, c.paragraphs_id is not null translated, c.translation_state translationState,
      c.fetch_error fetchError, c.translate_error translateError, c.published_at publishedAt, c.visibility,
      (select count(*) from chapter_pages cp where cp.chapter_id = c.id) pages,
      exists (select 1 from jobs j where j.target_id = c.id and j.type in ('fetch_chapter', 'translate_chapter')
        and j.status in ('queued', 'running')) active,
      (select max(h.last_at) from reading_history h where h.chapter_id = c.id and h.user_id = ${viewer.id}) openedAt
    from chapters c where c.novel_id = ${work.id} and ${visible}
    order by ${around === undefined ? sql`c.number ${newest ? sql`desc` : sql`asc`}` : sql`abs(c.number - ${around}), c.number desc`}
    limit ${around === undefined ? CHAPTERS_PER_PAGE : 3} offset ${around === undefined ? (page - 1) * CHAPTERS_PER_PAGE : 0}`);
  const permit = db
    .select({ allowTranslation: novels.allowTranslation })
    .from(novels)
    .where(eq(novels.id, work.id))
    .get()!;
  const chapters = rows.map((r): ChapterRow => {
    const hasSource = r.hasText || r.pages > 0 ? 1 : 0;
    const shared = { rights, language, kind, url: r.url, hasSource, translated: r.translated, ...permit };
    const state = isAdmin(viewer)
      ? stateOf({ ...shared, fetchError: r.fetchError, translateError: r.translateError }, () => r.active === 1)
      : !work.readable || !hasSource
        ? 'terkunci'
        : r.translationState === 'terbit'
          ? 'diterjemahkan'
          : 'asli';
    const finished = work.completed || (work.started && (r.number < current || (r.number > current && r.openedAt !== null)));
    return {
      id: r.id,
      number: r.number,
      title: r.title,
      state,
      reading: work.started && r.number === current && !work.completed ? 'sekarang' : finished ? 'selesai' : 'belum',
      minutes: r.hasText && work.readable ? minutesOf(r.size) : null,
      pages: r.pages,
      readAt: r.openedAt,
      publishedAt: r.publishedAt,
      draft: r.visibility === 'draf',
      review: r.translationState === 'tinjau' && needsReview(work),
    };
  });
  return { page, pages, chapters };
}

export interface ChapterOption {
  number: number;
  title: string;
}
/** Seluruh nomor dan judul bab, untuk pemilih bab di halaman baca. */
export const chapterOptions = (db: Db, viewer: Viewer, novelId: number): ChapterOption[] =>
  db.all<ChapterOption>(sql`select c.number, ${chapterTitle(viewer)} title from chapters c join novels n on n.id = c.novel_id
    where c.novel_id = ${novelId} and ${visibleChapter(viewer)} and n.deleted_at is null
    and ${isAdmin(viewer) ? sql`1` : sql`n.visibility = 'terbit'`} order by c.number`);
