import { sql, type SQL } from 'drizzle-orm';
import type { SessionUser } from './auth/users';
import type { Db } from './db/client';
import type { Kind, Rights, WorkStatus } from './db/schema';
import { READER_RIGHTS } from './rights';
import type { Hue } from './theme';

export type Viewer = Pick<SessionUser, 'id' | 'role'>;

/** Ringkasan satu karya untuk kartu, baris daftar, dan sorotan. */
export interface WorkCard {
  id: number;
  kind: Kind;
  title: string;
  hue: Hue;
  /** Hash gambar sampul. Kosong kalau belum ada, lalu dipakai ilustrasi bawaan sesuai warnanya. */
  cover: string | null;
  synopsis: string;
  authors: string[];
  genres: string[];
  status: WorkStatus | null;
  rights: Rights;
  total: number;
  /** Bab yang terakhir dibaca, atau bab pertama. */
  current: { number: number; title: string } | null;
  started: boolean;
  /** Bagian yang sudah dibaca, 0 sampai 100. */
  percent: number;
  completed: boolean;
  saved: boolean;
  readers: number;
  readAt: number | null;
  addedAt: number;
  /** Metadata atau daftar babnya sedang diambil. */
  loading: boolean;
  notice: string | null;
}

export const isAdmin = (viewer: Viewer): boolean => viewer.role === 'admin';

/** Karya `n` yang boleh dilihat. Admin melihat draf, tidak ada yang melihat karya yang dihapus. */
export const visibleWork = (viewer: Viewer): SQL =>
  isAdmin(viewer) ? sql`n.deleted_at is null` : sql`n.deleted_at is null and n.visibility = 'terbit'`;
export const visibleChapter = (viewer: Viewer): SQL => (isAdmin(viewer) ? sql`1` : sql`c.visibility = 'terbit'`);
/** Judul terjemahan yang belum ditinjau, atau milik karya yang isinya tertutup bagi pembaca, hanya terlihat oleh admin. */
export const chapterTitle = (viewer: Viewer, alias: 'c' | 'rc' = 'c'): SQL => {
  const t = sql.raw(alias);
  return isAdmin(viewer)
    ? sql`coalesce(${t}.title_id, ${t}.title_src)`
    : sql`iif(${t}.translation_state = 'terbit' and (select w.rights from novels w where w.id = ${t}.novel_id) in ${READER_RIGHTS}, coalesce(${t}.title_id, ${t}.title_src), ${t}.title_src)`;
};

export const READERS = sql`(select count(*) from (
  select user_id from reading_progress where novel_id = n.id union select user_id from novel_bookmarks where novel_id = n.id))`;

interface Row {
  id: number;
  kind: Kind;
  title: string;
  hue: Hue;
  cover: string | null;
  synopsis: string;
  authors: string | null;
  genres: string | null;
  status: WorkStatus | null;
  rights: Rights;
  total: number;
  first: number | null;
  firstTitle: string | null;
  readNumber: number | null;
  readTitle: string | null;
  before: number;
  part: number | null;
  finished: number | null;
  readAt: number | null;
  saved: number;
  readers: number;
  addedAt: number;
  loading: number;
  notice: string | null;
}

export interface Query {
  where?: SQL;
  order: SQL;
  limit?: number;
  offset?: number;
}

export function listWorks(db: Db, viewer: Viewer, { where, order, limit = 200, offset = 0 }: Query): WorkCard[] {
  const chapter = visibleChapter(viewer);
  const rows = db.all<Row>(sql`
    select n.id, n.kind, n.title, n.hue, im.hash cover, n.synopsis, n.status, n.rights, n.notice, n.created_at addedAt,
      (select group_concat(name, char(31)) from (select p.name from novel_people np join people p on p.id = np.person_id
        where np.novel_id = n.id and np.role = 'penulis' order by p.name)) authors,
      (select group_concat(name, char(31)) from (select g.name from novel_genres ng join genres g on g.id = ng.genre_id
        where ng.novel_id = n.id order by g.name)) genres,
      (select count(*) from chapters c where c.novel_id = n.id and ${chapter}) total,
      (select min(c.number) from chapters c where c.novel_id = n.id and ${chapter}) first,
      (select ${chapterTitle(viewer)} from chapters c where c.novel_id = n.id and ${chapter} order by c.number limit 1) firstTitle,
      rc.number readNumber, ${chapterTitle(viewer, 'rc')} readTitle, rp.finished, rp.updated_at readAt,
      (select count(*) from chapters c where c.novel_id = n.id and ${chapter} and c.number < rc.number) before,
      rp.paragraph * 1.0 / nullif(coalesce(nullif((select count(*) from chapter_pages cp where cp.chapter_id = rc.id), 0),
        json_array_length(rc.paragraphs_src)), 0) part,
      exists (select 1 from novel_bookmarks b where b.user_id = ${viewer.id} and b.novel_id = n.id) saved,
      ${READERS} readers,
      exists (select 1 from jobs j where j.type = 'refresh_novel' and j.target_id = n.id and j.status in ('queued', 'running')) loading
    from novels n
    left join images im on im.id = n.cover_id
    left join reading_progress rp on rp.novel_id = n.id and rp.user_id = ${viewer.id}
    left join chapters rc on rc.id = rp.chapter_id
    where ${visibleWork(viewer)} and ${where ?? sql`1`}
    order by ${order} limit ${limit} offset ${offset}`);
  return rows.map(toCard);
}

export const countWorks = (db: Db, viewer: Viewer, where: SQL): number =>
  db.get<{ n: number }>(sql`select count(*) n from novels n where ${visibleWork(viewer)} and ${where}`).n;

export const getWork = (db: Db, viewer: Viewer, id: number): WorkCard | null =>
  (Number.isSafeInteger(id) && listWorks(db, viewer, { where: sql`n.id = ${id}`, order: sql`n.id`, limit: 1 })[0]) || null;

const list = (joined: string | null): string[] => joined?.split('\u001f') ?? [];

function toCard(row: Row): WorkCard {
  const started = row.readNumber !== null;
  const done = row.before + (row.finished ? 1 : Math.min(1, row.part ?? 0));
  const completed = started && row.finished === 1 && row.before + 1 >= row.total;
  const current = started
    ? { number: row.readNumber!, title: row.readTitle! }
    : row.first === null
      ? null
      : { number: row.first, title: row.firstTitle! };
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    hue: row.hue,
    cover: row.cover,
    synopsis: row.synopsis,
    authors: list(row.authors),
    genres: list(row.genres),
    status: row.status,
    rights: row.rights,
    total: row.total,
    current,
    started,
    percent: started && row.total > 0 ? (completed ? 100 : Math.min(99, Math.round((done / row.total) * 100))) : 0,
    completed,
    saved: row.saved === 1,
    readers: row.readers,
    readAt: row.readAt,
    addedAt: row.addedAt,
    loading: row.loading === 1,
    notice: row.notice,
  };
}

const LAST_READ = sql`coalesce(rp.updated_at, 0) desc, n.id desc`;
const SAVED = (viewer: Viewer) => sql`exists (select 1 from novel_bookmarks b where b.user_id = ${viewer.id} and b.novel_id = n.id)`;
const READ = (viewer: Viewer) => sql`exists (select 1 from reading_progress r where r.user_id = ${viewer.id} and r.novel_id = n.id)`;

/** Pustaka pengguna: karya yang disimpan atau pernah dibaca, dari yang terakhir dibuka. */
export const listLibrary = (db: Db, viewer: Viewer): WorkCard[] =>
  listWorks(db, viewer, { where: sql`(${SAVED(viewer)} or ${READ(viewer)})`, order: LAST_READ, limit: 500 });

export type Sort = 'relevan' | 'baru' | 'diperbarui' | 'populer' | 'judul';
export interface Search {
  q?: string;
  kind?: Kind;
  status?: WorkStatus;
  genre?: string;
  tag?: string;
  library?: boolean;
  sort?: Sort;
  page?: number;
}
export const PER_PAGE = 24;

const ORDER: Record<Exclude<Sort, 'relevan'>, SQL> = {
  baru: sql`n.created_at desc, n.id desc`,
  diperbarui: sql`coalesce((select max(c.published_at) from chapters c where c.novel_id = n.id), n.updated_at) desc, n.id desc`,
  populer: sql`readers desc, n.updated_at desc, n.id desc`,
  judul: sql`n.title collate nocase, n.id`,
};

export function searchWorks(db: Db, viewer: Viewer, search: Search): { items: WorkCard[]; total: number; page: number; pages: number } {
  const words = (search.q ?? '').trim().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 8);
  const pattern = (word: string) => `%${word.replace(/[\\%_]/g, '\\$&')}%`;
  const conditions: SQL[] = [
    ...words.map(
      (word) => sql`(n.title like ${pattern(word)} escape '\\' or n.title_alt like ${pattern(word)} escape '\\'
        or n.title_original like ${pattern(word)} escape '\\' or n.synopsis like ${pattern(word)} escape '\\'
        or exists (select 1 from novel_people np join people p on p.id = np.person_id where np.novel_id = n.id and p.name like ${pattern(word)} escape '\\'))`,
    ),
    ...(search.kind ? [sql`n.kind = ${search.kind}`] : []),
    ...(search.status ? [sql`n.status = ${search.status}`] : []),
    ...(search.genre
      ? [sql`exists (select 1 from novel_genres ng join genres g on g.id = ng.genre_id where ng.novel_id = n.id and g.slug = ${search.genre})`]
      : []),
    ...(search.tag
      ? [sql`exists (select 1 from novel_tags nt join tags t on t.id = nt.tag_id where nt.novel_id = n.id and t.slug = ${search.tag})`]
      : []),
    ...(search.library ? [sql`(${SAVED(viewer)} or ${READ(viewer)})`] : []),
  ];
  const where = conditions.length > 0 ? sql.join(conditions, sql` and `) : sql`1`;
  const total = countWorks(db, viewer, where);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, Math.max(1, search.page ?? 1));
  // Judul yang diawali kata kunci lebih relevan daripada kecocokan di sinopsis.
  const relevant = words[0]
    ? sql`(n.title like ${`${words[0].replace(/[\\%_]/g, '\\$&')}%`} escape '\\') desc, (n.title like ${pattern(words[0])} escape '\\') desc, ${ORDER.populer}`
    : ORDER.diperbarui;
  const sort = search.sort ?? 'relevan';
  const order = sort === 'relevan' ? relevant : ORDER[sort];
  return { items: listWorks(db, viewer, { where, order, limit: PER_PAGE, offset: (page - 1) * PER_PAGE }), total, page, pages };
}

export interface Explore {
  spotlight: WorkCard | null;
  popular: WorkCard[];
  recommended: WorkCard[];
  updated: WorkCard[];
  added: WorkCard[];
}

export function explore(db: Db, viewer: Viewer, kind?: Kind): Explore {
  const where = kind ? sql`n.kind = ${kind}` : sql`1`;
  const pick = (order: SQL, limit: number, extra: SQL = sql`1`) => listWorks(db, viewer, { where: sql`${where} and ${extra}`, order, limit });
  const mine = sql`(${SAVED(viewer)} or ${READ(viewer)})`;
  // Rekomendasi: karya di luar pustaka yang genrenya paling banyak sama dengan isi pustaka.
  const overlap = sql`(select count(*) from novel_genres ng where ng.novel_id = n.id and ng.genre_id in (
    select g2.genre_id from novel_genres g2 where g2.novel_id in (
      select novel_id from novel_bookmarks where user_id = ${viewer.id} union select novel_id from reading_progress where user_id = ${viewer.id})))`;
  const [featured] = pick(sql`n.featured_at desc`, 1, sql`n.featured_at is not null`);
  return {
    spotlight: featured ?? pick(sql`(n.synopsis <> '') desc, ${ORDER.populer}`, 1)[0] ?? null,
    popular: pick(ORDER.populer, 3, sql`${READERS} > 0`),
    recommended: pick(sql`${overlap} desc, ${ORDER.populer}`, 3, sql`not ${mine}`),
    updated: pick(ORDER.diperbarui, 6, sql`exists (select 1 from chapters c where c.novel_id = n.id and ${visibleChapter(viewer)})`),
    added: pick(ORDER.baru, 6),
  };
}

export interface Term {
  slug: string;
  name: string;
  count: number;
}
/** Genre yang dipakai karya yang terlihat, dari yang paling banyak. */
export const usedGenres = (db: Db, viewer: Viewer): Term[] =>
  db.all<Term>(sql`select g.slug, g.name, count(*) count from genres g join novel_genres ng on ng.genre_id = g.id
    join novels n on n.id = ng.novel_id where ${visibleWork(viewer)} group by g.id order by count desc, g.name limit 40`);
