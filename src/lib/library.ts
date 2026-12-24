import { and, eq, sql } from 'drizzle-orm';
import { chapterTitle, isAdmin, visibleChapter, visibleWork, type Viewer } from './catalog';
import type { Db } from './db/client';
import { chapterBookmarks, chapters, novelBookmarks, novels, readingHistory, readingProgress, type Kind, type Rights } from './db/schema';
import { minutesOf } from './novels';
import { canShowContent } from './rights';
import { plainText } from './text/inline';
import type { Hue } from './theme';
import { wibDate } from './time';

const DAY = 86_400_000;

const workExists = (db: Db, viewer: Viewer, id: number): boolean =>
  Number.isSafeInteger(id) && db.get(sql`select 1 from novels n where n.id = ${id} and ${visibleWork(viewer)}`) !== undefined;
const chapterExists = (db: Db, viewer: Viewer, id: number): boolean =>
  Number.isSafeInteger(id) &&
  db.get(sql`select 1 from chapters c join novels n on n.id = c.novel_id where c.id = ${id} and ${visibleWork(viewer)} and ${visibleChapter(viewer)}`) !== undefined;

/** Bab yang boleh dibuka pengguna ini. */
export const canOpenChapter = chapterExists;

/** Menyimpan atau melepas karya dari pustaka. null kalau karyanya tidak ada. */
export function setSaved(db: Db, viewer: Viewer, novelId: number, saved: boolean, now: Date): boolean | null {
  if (!workExists(db, viewer, novelId)) return null;
  const mine = and(eq(novelBookmarks.userId, viewer.id), eq(novelBookmarks.novelId, novelId));
  if (saved) db.insert(novelBookmarks).values({ userId: viewer.id, novelId, createdAt: now.getTime() }).onConflictDoNothing().run();
  else db.delete(novelBookmarks).where(mine).run();
  return saved;
}

export function setChapterMark(
  db: Db,
  viewer: Viewer,
  chapterId: number,
  marked: boolean,
  paragraph: number,
  now: Date,
): boolean | null {
  if (!chapterExists(db, viewer, chapterId)) return null;
  const at = Number.isSafeInteger(paragraph) && paragraph >= 0 ? paragraph : 0;
  if (marked)
    db.insert(chapterBookmarks)
      .values({ userId: viewer.id, chapterId, paragraph: at, createdAt: now.getTime() })
      .onConflictDoUpdate({ target: [chapterBookmarks.userId, chapterBookmarks.chapterId], set: { paragraph: at } })
      .run();
  else
    db.delete(chapterBookmarks)
      .where(and(eq(chapterBookmarks.userId, viewer.id), eq(chapterBookmarks.chapterId, chapterId)))
      .run();
  return marked;
}

export interface ChapterMark {
  chapterId: number;
  novelId: number;
  kind: Kind;
  novelTitle: string;
  hue: Hue;
  cover: string | null;
  number: number;
  title: string;
  savedAt: number;
  paragraph: number;
  /** Potongan paragraf yang ditandai. Kosong untuk komik dan karya yang isinya tidak boleh ditampilkan. */
  quote: string | null;
}

const QUOTE = 140;
const quoteFrom = (paragraphs: string[] | null, index: number): string | null => {
  const text = plainText(paragraphs?.[index] ?? paragraphs?.[0] ?? '').trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  const short = text.length > QUOTE ? `${text.slice(0, QUOTE).replace(/[\s.,;:]+\S*$/, '')}…` : text;
  // Kutipan di dalam kutipan memakai tanda petik tunggal.
  return `“${short.replace(/[“„]/g, '‘').replace(/”/g, '’').replace(/"/g, "'")}”`;
};

interface MarkRow extends Omit<ChapterMark, 'quote'> {
  rights: Rights;
  source: string | null;
  translated: string | null;
}

export function listChapterMarks(db: Db, viewer: Viewer): ChapterMark[] {
  const translated = isAdmin(viewer) ? sql`c.paragraphs_id` : sql`iif(c.translation_state = 'terbit', c.paragraphs_id, null)`;
  return db
    .all<MarkRow>(sql`select b.chapter_id chapterId, n.id novelId, n.kind, n.title novelTitle, n.hue, im.hash cover, c.number,
      ${chapterTitle(viewer)} title, b.created_at savedAt, b.paragraph, n.rights, c.paragraphs_src source, ${translated} translated
      from chapter_bookmarks b join chapters c on c.id = b.chapter_id join novels n on n.id = c.novel_id
      left join images im on im.id = n.cover_id
      where b.user_id = ${viewer.id} and ${visibleWork(viewer)} and ${visibleChapter(viewer)}
      order by b.created_at desc limit 200`)
    .map(({ rights, source, translated: text, ...row }) => {
      const raw = text ?? source;
      const readable = isAdmin(viewer) || canShowContent({ rights });
      return { ...row, quote: raw && readable ? quoteFrom(JSON.parse(raw) as string[], row.paragraph) : null };
    });
}

export interface Place {
  quote: string | null;
  /** Perkiraan menit yang tersisa di bab itu. */
  minutesLeft: number | null;
}

/** Tempat terakhir membaca satu karya: kutipan paragrafnya dan sisa waktu baca di bab itu. */
export function lastPlace(db: Db, viewer: Viewer, novelId: number): Place {
  const row = db
    .select({
      rights: novels.rights,
      source: chapters.paragraphsSrc,
      translation: chapters.paragraphsId,
      state: chapters.translationState,
      paragraph: readingProgress.paragraph,
    })
    .from(readingProgress)
    .innerJoin(chapters, eq(chapters.id, readingProgress.chapterId))
    .innerJoin(novels, eq(novels.id, readingProgress.novelId))
    .where(and(eq(readingProgress.userId, viewer.id), eq(readingProgress.novelId, novelId)))
    .get();
  if (!row?.source || !(isAdmin(viewer) || canShowContent(row))) return { quote: null, minutesLeft: null };
  const text = (isAdmin(viewer) || row.state === 'terbit' ? row.translation : null) ?? row.source;
  const left = text.slice(row.paragraph).reduce((sum, p) => sum + p.length, 0);
  return { quote: quoteFrom(text, row.paragraph), minutesLeft: minutesOf(left) };
}

export interface HistoryEntry {
  id: number;
  novelId: number;
  kind: Kind;
  novelTitle: string;
  hue: Hue;
  cover: string | null;
  number: number;
  title: string;
  lastAt: number;
  minutes: number;
}
export interface HistoryPage {
  groups: { label: string; entries: HistoryEntry[] }[];
  page: number;
  pages: number;
}
export const HISTORY_PER_PAGE = 50;

const groupOf = (at: number, now: Date): string => {
  const today = wibDate(now);
  const day = wibDate(new Date(at));
  if (day === today) return 'Hari ini';
  if (day === wibDate(new Date(now.getTime() - DAY))) return 'Kemarin';
  if (at > now.getTime() - 7 * DAY) return 'Tujuh hari terakhir';
  return 'Lebih lama';
};

export function listHistory(db: Db, viewer: Viewer, now: Date, wanted = 1): HistoryPage {
  const from = sql`from reading_history h join chapters c on c.id = h.chapter_id join novels n on n.id = h.novel_id
    where h.user_id = ${viewer.id} and ${visibleWork(viewer)} and ${visibleChapter(viewer)}`;
  const total = db.get<{ n: number }>(sql`select count(*) n ${from}`).n;
  const pages = Math.max(1, Math.ceil(total / HISTORY_PER_PAGE));
  const page = Math.min(pages, Math.max(1, wanted));
  const rows = db.all<Omit<HistoryEntry, 'minutes'> & { seconds: number }>(sql`select h.id, n.id novelId, n.kind, n.title novelTitle, n.hue,
    (select hash from images where id = n.cover_id) cover, c.number, ${chapterTitle(viewer)} title, h.last_at lastAt, h.seconds
    ${from} order by h.last_at desc, h.id desc limit ${HISTORY_PER_PAGE} offset ${(page - 1) * HISTORY_PER_PAGE}`);
  const groups: HistoryPage['groups'] = [];
  for (const { seconds, ...row } of rows) {
    const label = groupOf(row.lastAt, now);
    if (groups.at(-1)?.label !== label) groups.push({ label, entries: [] });
    groups.at(-1)!.entries.push({ ...row, minutes: Math.round(seconds / 60) });
  }
  return { groups, page, pages };
}

/** Menghapus catatan riwayat. Posisi baca dan penanda tidak ikut terhapus. */
export const clearHistory = (db: Db, userId: number): number =>
  db.delete(readingHistory).where(eq(readingHistory.userId, userId)).run().changes;
export const removeHistory = (db: Db, userId: number, id: number): void =>
  void db.delete(readingHistory).where(and(eq(readingHistory.userId, userId), eq(readingHistory.id, id))).run();

export interface ReadingStats {
  /** Karya di pustaka. */
  works: number;
  chapters: number;
  weekMinutes: number;
  weekChapters: number;
}
export function readingStats(db: Db, userId: number, now: Date): ReadingStats {
  const since = now.getTime() - 7 * DAY;
  return db.get<ReadingStats>(sql`select
    (select count(*) from (select novel_id from novel_bookmarks where user_id = ${userId} union select novel_id from reading_progress where user_id = ${userId})) works,
    (select count(distinct chapter_id) from reading_history where user_id = ${userId}) chapters,
    (select coalesce(sum(seconds), 0) / 60 from reading_history where user_id = ${userId} and last_at > ${since}) weekMinutes,
    (select count(distinct chapter_id) from reading_history where user_id = ${userId} and last_at > ${since}) weekChapters`);
}

/** Seluruh data milik satu pengguna, untuk diunduh sendiri. Tidak memuat isi karya. */
export function exportArchive(db: Db, viewer: Viewer & { username: string; displayName: string; email: string | null }, now: Date) {
  const all = (query: ReturnType<typeof sql>) => db.all<Record<string, unknown>>(query);
  const date = (column: string) => sql.raw(`strftime('%Y-%m-%dT%H:%M:%SZ', ${column} / 1000, 'unixepoch')`);
  return {
    dibuat: now.toISOString(),
    pengguna: { username: viewer.username, nama: viewer.displayName, email: viewer.email },
    pustaka: all(sql`select n.kind jenis, n.title judul, n.source_url tautan, ${date('b.created_at')} disimpan
      from novel_bookmarks b join novels n on n.id = b.novel_id where b.user_id = ${viewer.id} order by b.created_at`),
    posisi: all(sql`select n.title judul, c.number bab, p.paragraph posisi, p.finished selesai, ${date('p.updated_at')} dibaca
      from reading_progress p join novels n on n.id = p.novel_id join chapters c on c.id = p.chapter_id where p.user_id = ${viewer.id} order by p.updated_at`),
    penandaBab: all(sql`select n.title judul, c.number bab, b.paragraph posisi, ${date('b.created_at')} disimpan
      from chapter_bookmarks b join chapters c on c.id = b.chapter_id join novels n on n.id = c.novel_id where b.user_id = ${viewer.id} order by b.created_at`),
    riwayat: all(sql`select n.title judul, c.number bab, h.day tanggal, h.seconds detik
      from reading_history h join chapters c on c.id = h.chapter_id join novels n on n.id = h.novel_id where h.user_id = ${viewer.id} order by h.opened_at`),
  };
}
