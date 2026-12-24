import { and, asc, count, desc, eq, isNotNull, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { fieldErrors, type FieldErrors } from './auth/users';
import { writeTx, type Db } from './db/client';
import {
  chapterPages,
  chapters,
  contentSources,
  genres,
  images,
  novelBookmarks,
  novelGenres,
  novelPeople,
  novels,
  novelTags,
  people,
  tags,
  type Credit,
  type Kind,
  type Visibility,
} from './db/schema';
import { LANGUAGES } from './labels';
import { MAX_CHAPTER_CHARS, toParagraphs } from './manuscript';
import { canTranslate, canUseContent, needsReview, NO_CONTENT, RIGHTS } from './rights';
import { slugify, splitNames } from './slug';
import { HUE_NAMES, type Hue } from './theme';

type Result = { ok: true } | { error: string };

const optional = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`).transform((v) => v || null);
const nameList = z.string().transform((v) => splitNames(v));

export const WorkForm = z
  .object({
    kind: z.enum(['novel', 'komik']),
    title: z.string().trim().min(1, 'Judul tidak boleh kosong.').max(300, 'Maksimal 300 karakter.'),
    titleAlt: optional(500),
    titleOriginal: optional(300),
    synopsis: z.string().trim().max(10_000, 'Maksimal 10.000 karakter.'),
    authors: nameList,
    artists: nameList,
    publisher: optional(200),
    genres: nameList,
    tags: nameList,
    language: z.string().refine((v) => v in LANGUAGES, 'Pilih bahasa dari daftar.'),
    status: z.union([z.enum(['berjalan', 'tamat', 'hiatus', 'dihentikan']), z.literal('')]).transform((v) => v || null),
    releaseYear: z
      .string()
      .trim()
      .regex(/^(\d{4})?$/, 'Tulis tahun dengan empat angka.')
      .transform((v) => (v ? Number(v) : null)),
    hue: z.union([z.enum(HUE_NAMES as [Hue, ...Hue[]]), z.literal('')]).transform((v) => v || null),
    sourceUrl: z
      .string()
      .trim()
      .max(500, 'Maksimal 500 karakter.')
      .refine((v) => v === '' || (/^https?:\/\//i.test(v) && URL.canParse(v)), 'Isi alamat lengkap yang diawali https://.')
      .transform((v) => v || null),
    rights: z.enum(Object.keys(RIGHTS) as [keyof typeof RIGHTS, ...(keyof typeof RIGHTS)[]]),
    rightsNote: z.string().trim().max(2000, 'Maksimal 2.000 karakter.'),
    license: z.string().trim().max(300, 'Maksimal 300 karakter.'),
    allowTranslation: z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean()),
    cover: z.string().regex(/^([0-9a-f]{64})?$/, 'Gambar sampul tidak dikenal.'),
  })
  .refine((v) => !RIGHTS[v.rights].readers || v.rightsNote !== '', {
    path: ['rightsNote'],
    message: 'Tulis dasar izinnya, misalnya nama pemegang hak dan tanggal persetujuan.',
  })
  .refine((v) => !v.allowTranslation || RIGHTS[v.rights].content, {
    path: ['allowTranslation'],
    message: 'Izin menerjemahkan butuh izin isi lebih dulu.',
  });
export type WorkInput = z.output<typeof WorkForm>;

export function parseWork(form: FormData): { input: WorkInput } | { errors: FieldErrors } {
  const result = WorkForm.safeParse(Object.fromEntries([...form].filter(([, v]) => typeof v === 'string')));
  return result.success ? { input: result.data } : { errors: fieldErrors(result.error) };
}

export function leastUsedHue(db: Db): Hue {
  const used = new Map(
    db.select({ hue: novels.hue, n: count() }).from(novels).groupBy(novels.hue).all().map((r) => [r.hue, r.n]),
  );
  return HUE_NAMES.reduce((best, hue) => ((used.get(hue) ?? 0) < (used.get(best) ?? 0) ? hue : best));
}

/** Menyimpan karya baru atau mengubah yang ada. Karya baru selalu draf sampai diterbitkan. */
export function saveWork(db: Db, id: number | null, input: WorkInput, userId: number, now: Date): { id: number } | { errors: FieldErrors } {
  const { authors, artists, genres: genreNames, tags: tagNames, cover, hue, ...fields } = input;
  return writeTx(db, (): { id: number } | { errors: FieldErrors } => {
    if (fields.sourceUrl) {
      const other = db
        .select({ id: novels.id })
        .from(novels)
        .where(and(eq(novels.sourceUrl, fields.sourceUrl), id === null ? undefined : ne(novels.id, id)))
        .get();
      if (other) return { errors: { sourceUrl: `Tautan ini sudah dipakai karya nomor ${other.id}.` } };
    }
    const coverId = cover ? (db.select({ id: images.id }).from(images).where(eq(images.hash, cover)).get()?.id ?? null) : null;
    const values = { ...fields, coverId, updatedAt: now.getTime() };
    let workId = id;
    if (workId === null) {
      const source = db.select({ id: contentSources.id }).from(contentSources).where(eq(contentSources.slug, 'unggahan')).get();
      workId = db
        .insert(novels)
        .values({ ...values, hue: hue ?? leastUsedHue(db), sourceId: source?.id ?? null, createdAt: now.getTime() })
        .returning({ id: novels.id })
        .get().id;
      db.insert(novelBookmarks).values({ userId, novelId: workId, createdAt: now.getTime() }).run();
    } else if (db.update(novels).set({ ...values, ...(hue && { hue }) }).where(eq(novels.id, workId)).run().changes === 0)
      return { errors: { title: 'Karya ini sudah tidak ada.' } };
    setGenres(db, workId, genreNames);
    setTags(db, workId, tagNames);
    setPeople(db, workId, 'penulis', authors);
    setPeople(db, workId, 'ilustrator', artists);
    return { id: workId };
  });
}

type TermTable = typeof genres | typeof tags | typeof people;

/** Id untuk tiap nama. Nama yang ejaannya setara memakai entri yang sudah ada. */
function termIds(db: Db, table: TermTable, names: string[]): number[] {
  const ids = names.map((name) => {
    const slug = slugify(name);
    if (!slug) return null;
    db.insert(table).values({ slug, name }).onConflictDoNothing().run();
    return db.select({ id: table.id }).from(table).where(eq(table.slug, slug)).get()!.id;
  });
  return [...new Set(ids.filter((id): id is number => id !== null))];
}

export function setGenres(db: Db, novelId: number, names: string[]): void {
  db.delete(novelGenres).where(eq(novelGenres.novelId, novelId)).run();
  for (const genreId of termIds(db, genres, names)) db.insert(novelGenres).values({ novelId, genreId }).run();
}
export function setTags(db: Db, novelId: number, names: string[]): void {
  db.delete(novelTags).where(eq(novelTags.novelId, novelId)).run();
  for (const tagId of termIds(db, tags, names)) db.insert(novelTags).values({ novelId, tagId }).run();
}
export function setPeople(db: Db, novelId: number, role: Credit, names: string[]): void {
  db.delete(novelPeople).where(and(eq(novelPeople.novelId, novelId), eq(novelPeople.role, role))).run();
  for (const personId of termIds(db, people, names)) db.insert(novelPeople).values({ novelId, personId, role }).run();
}

export function setWorkVisibility(db: Db, id: number, visibility: Visibility, now: Date): void {
  const at = now.getTime();
  db.update(novels)
    .set({ visibility, updatedAt: at, ...(visibility === 'terbit' && { publishedAt: sql`coalesce(${novels.publishedAt}, ${at})` }) })
    .where(eq(novels.id, id))
    .run();
}

/** Hanya satu karya yang menjadi sorotan. */
export function setFeatured(db: Db, id: number, featured: boolean, now: Date): void {
  writeTx(db, () => {
    db.update(novels).set({ featuredAt: null }).where(isNotNull(novels.featuredAt)).run();
    if (featured) db.update(novels).set({ featuredAt: now.getTime() }).where(eq(novels.id, id)).run();
  });
}

/** Karya yang dihapus hanya disembunyikan, jadi bab, posisi baca, dan penandanya bisa dipulihkan. */
export const setDeleted = (db: Db, id: number, deleted: boolean, now: Date): void =>
  void db.update(novels).set({ deletedAt: deleted ? now.getTime() : null, featuredAt: null }).where(eq(novels.id, id)).run();

export interface AdminWork {
  id: number;
  kind: Kind;
  title: string;
  hue: Hue;
  cover: string | null;
  rights: keyof typeof RIGHTS;
  allowTranslation: boolean;
  visibility: Visibility;
  featured: boolean;
  deleted: boolean;
  source: string | null;
  updatedAt: number;
  chapters: number;
  withContent: number;
  translated: number;
  waiting: number;
}
export type WorkFilter = 'semua' | 'novel' | 'komik' | 'draf' | 'izin' | 'sampah';
export const ADMIN_PER_PAGE = 50;

export function listAdminWorks(db: Db, { q = '', filter = 'semua', page = 1 }: { q?: string; filter?: WorkFilter; page?: number } = {}) {
  const word = q.trim().slice(0, 100);
  const FILTERS: Record<WorkFilter, SQL | undefined> = {
    semua: isNull(novels.deletedAt),
    novel: and(isNull(novels.deletedAt), eq(novels.kind, 'novel')),
    komik: and(isNull(novels.deletedAt), eq(novels.kind, 'komik')),
    draf: and(isNull(novels.deletedAt), eq(novels.visibility, 'draf')),
    izin: and(isNull(novels.deletedAt), eq(novels.rights, 'belum_diverifikasi')),
    sampah: isNotNull(novels.deletedAt),
  };
  const where = and(FILTERS[filter], word ? sql`${novels.title} like ${`%${word.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'` : undefined);
  const total = db.select({ n: count() }).from(novels).where(where).get()!.n;
  const of = (condition: SQL) => sql<number>`(select count(*) from chapters c where c.novel_id = ${novels}.id and ${condition})`;
  const items: AdminWork[] = db
    .select({
      id: novels.id,
      kind: novels.kind,
      title: novels.title,
      hue: novels.hue,
      cover: images.hash,
      rights: novels.rights,
      allowTranslation: novels.allowTranslation,
      visibility: novels.visibility,
      featured: sql<number>`${novels.featuredAt} is not null`,
      deleted: sql<number>`${novels.deletedAt} is not null`,
      source: contentSources.name,
      updatedAt: novels.updatedAt,
      chapters: of(sql`1`),
      withContent: of(sql`(c.paragraphs_src is not null or exists (select 1 from chapter_pages cp where cp.chapter_id = c.id))`),
      translated: of(sql`c.translation_state = 'terbit'`),
      waiting: of(sql`c.translation_state = 'tinjau'`),
    })
    .from(novels)
    .leftJoin(images, eq(images.id, novels.coverId))
    .leftJoin(contentSources, eq(contentSources.id, novels.sourceId))
    .where(where)
    .orderBy(desc(novels.updatedAt), desc(novels.id))
    .limit(ADMIN_PER_PAGE)
    .offset((Math.max(1, page) - 1) * ADMIN_PER_PAGE)
    .all()
    .map((row) => ({ ...row, waiting: needsReview(row) ? row.waiting : 0, featured: row.featured === 1, deleted: row.deleted === 1 }));
  return { items, total, pages: Math.max(1, Math.ceil(total / ADMIN_PER_PAGE)) };
}

export type EditableWork = Record<keyof WorkInput, string> & {
  id: number;
  allowed: boolean;
  /** Terjemahan AI bisa dijalankan. */
  translatable: boolean;
  chapters: number;
  translated: number;
  /** Gagal diambil atau diterjemahkan. Tidak diulang sendiri. */
  failed: number;
  /** Terjemahannya ditinjau dulu sebelum tampil ke pembaca. */
  reviewed: boolean;
  visibility: Visibility;
  featured: boolean;
  deleted: boolean;
  notice: string | null;
  automatic: boolean;
};

/** Isian formulir untuk karya yang sudah ada. */
export function getEditableWork(db: Db, id: number): EditableWork | null {
  const row = db
    .select({ novel: novels, cover: images.hash, automatic: contentSources.automatic })
    .from(novels)
    .leftJoin(images, eq(images.id, novels.coverId))
    .leftJoin(contentSources, eq(contentSources.id, novels.sourceId))
    .where(eq(novels.id, id))
    .get();
  if (!row) return null;
  const { novel } = row;
  const credits = (role: Credit) =>
    db
      .select({ name: people.name })
      .from(novelPeople)
      .innerJoin(people, eq(people.id, novelPeople.personId))
      .where(and(eq(novelPeople.novelId, id), eq(novelPeople.role, role)))
      .orderBy(asc(people.name))
      .all();
  const join = (rows: { name: string }[]) => rows.map((r) => r.name).join(', ');
  return {
    id,
    kind: novel.kind,
    title: novel.title,
    titleAlt: novel.titleAlt ?? '',
    titleOriginal: novel.titleOriginal ?? '',
    synopsis: novel.synopsis,
    authors: join(credits('penulis')),
    artists: join(credits('ilustrator')),
    publisher: novel.publisher ?? '',
    genres: join(
      db
        .select({ name: genres.name })
        .from(novelGenres)
        .innerJoin(genres, eq(genres.id, novelGenres.genreId))
        .where(eq(novelGenres.novelId, id))
        .orderBy(asc(genres.name))
        .all(),
    ),
    tags: join(
      db
        .select({ name: tags.name })
        .from(novelTags)
        .innerJoin(tags, eq(tags.id, novelTags.tagId))
        .where(eq(novelTags.novelId, id))
        .orderBy(asc(tags.name))
        .all(),
    ),
    language: novel.language,
    status: novel.status ?? '',
    releaseYear: novel.releaseYear ? String(novel.releaseYear) : '',
    hue: novel.hue,
    sourceUrl: novel.sourceUrl ?? '',
    rights: novel.rights,
    rightsNote: novel.rightsNote,
    license: novel.license,
    allowTranslation: novel.allowTranslation ? 'on' : '',
    cover: row.cover ?? '',
    allowed: canUseContent(novel),
    translatable: canTranslate(novel),
    ...db.get<{ chapters: number; translated: number; failed: number }>(
      sql`select count(*) chapters, count(paragraphs_id) translated,
        count(iif(paragraphs_id is null, coalesce(fetch_error, translate_error), null)) failed from chapters where novel_id = ${id}`,
    ),
    reviewed: needsReview(novel),
    visibility: novel.visibility,
    featured: novel.featuredAt !== null,
    deleted: novel.deletedAt !== null,
    notice: novel.notice,
    automatic: row.automatic === true,
  };
}

const novelOf = (db: Db, id: number) => db.select().from(novels).where(eq(novels.id, id)).get();

const ChapterFields = z.object({
  number: z.coerce.number('Tulis nomor bab dengan angka.').int('Nomor bab harus bilangan bulat.').min(0, 'Nomor bab minimal 0.').max(1_000_000, 'Nomor bab terlalu besar.'),
  title: z.string().trim().max(300, 'Maksimal 300 karakter.'),
  text: z.string().max(MAX_CHAPTER_CHARS, 'Naskah bab ini terlalu panjang.').default(''),
});

/** Menambah bab baru, atau mengubah bab yang ada kalau `chapterId` diisi. Bab baru selalu draf. */
export function saveChapter(
  db: Db,
  novelId: number,
  chapterId: number | null,
  raw: { number: unknown; title: unknown; text?: unknown },
  now: Date,
): { id: number } | { errors: FieldErrors } {
  const parsed = ChapterFields.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { number, title, text } = parsed.data;
  return writeTx(db, (): { id: number } | { errors: FieldErrors } => {
    const novel = novelOf(db, novelId);
    if (!novel) return { errors: { number: 'Karya ini sudah tidak ada.' } };
    const paragraphs = novel.kind === 'novel' ? toParagraphs(text) : [];
    if (paragraphs.length > 0 && !canUseContent(novel)) return { errors: { text: NO_CONTENT } };
    const same = db
      .select({ id: chapters.id })
      .from(chapters)
      .where(and(eq(chapters.novelId, novelId), eq(chapters.number, number), chapterId === null ? undefined : ne(chapters.id, chapterId)))
      .get();
    if (same) return { errors: { number: `Bab ${number} sudah ada.` } };
    const base = { number, titleSrc: title || `Bab ${number}` };
    if (chapterId === null) {
      const { id } = db
        .insert(chapters)
        .values({ ...base, novelId, paragraphsSrc: paragraphs.length > 0 ? paragraphs : null, visibility: 'draf', createdAt: now.getTime() })
        .returning({ id: chapters.id })
        .get();
      return { id };
    }
    const old = db.select().from(chapters).where(and(eq(chapters.id, chapterId), eq(chapters.novelId, novelId))).get();
    if (!old) return { errors: { number: 'Bab ini sudah tidak ada.' } };
    const changed = paragraphs.length > 0 && JSON.stringify(paragraphs) !== JSON.stringify(old.paragraphsSrc);
    db.update(chapters)
      .set({ ...base, ...(changed && { paragraphsSrc: paragraphs, fetchError: null }) })
      .where(eq(chapters.id, chapterId))
      .run();
    return { id: chapterId };
  });
}

/** Menerbitkan bab yang ada isinya, atau menariknya kembali menjadi draf. */
export function setChapterVisibility(db: Db, ids: number[], visibility: Visibility, now: Date): { changed: number; empty: number } {
  return writeTx(db, () => {
    let changed = 0;
    let empty = 0;
    for (const id of ids) {
      const row = db
        .select({
          filled: sql<number>`(${chapters.paragraphsSrc} is not null or ${chapters.url} is not null or exists (select 1 from chapter_pages cp where cp.chapter_id = ${chapters}.id))`,
          novelId: chapters.novelId,
        })
        .from(chapters)
        .where(eq(chapters.id, id))
        .get();
      if (!row) continue;
      if (visibility === 'terbit' && !row.filled) {
        empty++;
        continue;
      }
      db.update(chapters)
        .set({ visibility, ...(visibility === 'terbit' && { publishedAt: sql`coalesce(${chapters.publishedAt}, ${now.getTime()})` }) })
        .where(eq(chapters.id, id))
        .run();
      db.update(novels).set({ updatedAt: now.getTime() }).where(eq(novels.id, row.novelId)).run();
      changed++;
    }
    return { changed, empty };
  });
}

export const deleteChapter = (db: Db, id: number): void => void db.delete(chapters).where(eq(chapters.id, id)).run();

/** Menambahkan gambar sebagai halaman terakhir. Gambar yang sama persis di bab yang sama tidak digandakan. */
export function addPage(db: Db, chapterId: number, imageId: number): Result {
  return writeTx(db, () => {
    const row = db
      .select({ novel: novels })
      .from(chapters)
      .innerJoin(novels, eq(novels.id, chapters.novelId))
      .where(eq(chapters.id, chapterId))
      .get();
    if (!row) return { error: 'Bab tidak ditemukan.' };
    if (row.novel.kind !== 'komik') return { error: 'Halaman gambar hanya untuk komik.' };
    if (!canUseContent(row.novel)) return { error: NO_CONTENT };
    const mine = eq(chapterPages.chapterId, chapterId);
    if (db.select({ id: chapterPages.id }).from(chapterPages).where(and(mine, eq(chapterPages.imageId, imageId))).get()) return { ok: true };
    const { last } = db.select({ last: sql<number>`coalesce(max(${chapterPages.position}), -1)` }).from(chapterPages).where(mine).get()!;
    db.insert(chapterPages).values({ chapterId, imageId, position: last + 1 }).run();
    return { ok: true };
  });
}

/** Menyusun ulang halaman menurut urutan id. Halaman yang tidak disebut dihapus dari bab. */
export function arrangePages(db: Db, chapterId: number, order: number[]): void {
  writeTx(db, () => {
    const current = db.select().from(chapterPages).where(eq(chapterPages.chapterId, chapterId)).all();
    const byId = new Map(current.map((p) => [p.id, p]));
    const kept = [...new Set(order)].flatMap((id) => byId.get(id) ?? []);
    db.delete(chapterPages).where(eq(chapterPages.chapterId, chapterId)).run();
    kept.forEach((page, position) => db.insert(chapterPages).values({ ...page, position }).run());
  });
}

export const listPages = (db: Db, chapterId: number) =>
  db
    .select({ id: chapterPages.id, hash: images.hash, width: images.width, height: images.height, bytes: images.bytes })
    .from(chapterPages)
    .innerJoin(images, eq(images.id, chapterPages.imageId))
    .where(eq(chapterPages.chapterId, chapterId))
    .orderBy(asc(chapterPages.position))
    .all();

export type Taxonomy = 'genre' | 'tag' | 'orang';
const TABLES = {
  genre: { table: genres, link: 'novel_genres', key: 'genre_id' },
  tag: { table: tags, link: 'novel_tags', key: 'tag_id' },
  orang: { table: people, link: 'novel_people', key: 'person_id' },
} as const;

export function listTerms(db: Db, type: Taxonomy): { id: number; name: string; slug: string; used: number }[] {
  const { table, link, key } = TABLES[type];
  return db
    .select({
      id: table.id,
      name: table.name,
      slug: table.slug,
      used: sql<number>`(select count(distinct l.novel_id) from ${sql.raw(link)} l where l.${sql.raw(key)} = ${table}.id)`,
    })
    .from(table)
    .orderBy(sql`${table.name} collate nocase`)
    .all();
}

export function addTerm(db: Db, type: Taxonomy, name: string): Result {
  const [clean] = splitNames(name.replaceAll(',', ' '));
  if (!clean) return { error: 'Nama tidak boleh kosong.' };
  const { table } = TABLES[type];
  const { changes } = db.insert(table).values({ name: clean, slug: slugify(clean) }).onConflictDoNothing().run();
  return changes > 0 ? { ok: true } : { error: `"${clean}" sudah ada.` };
}

/** Mengganti nama. Kalau nama barunya sudah dipakai entri lain, keduanya digabung. */
export function renameTerm(db: Db, type: Taxonomy, id: number, name: string): Result {
  const [clean] = splitNames(name.replaceAll(',', ' '));
  if (!clean) return { error: 'Nama tidak boleh kosong.' };
  const { table, link, key } = TABLES[type];
  return writeTx(db, () => {
    const slug = slugify(clean);
    const other = db.select({ id: table.id }).from(table).where(and(eq(table.slug, slug), ne(table.id, id))).get();
    if (other) {
      db.run(sql`update or ignore ${sql.raw(link)} set ${sql.raw(key)} = ${other.id} where ${sql.raw(key)} = ${id}`);
      db.delete(table).where(eq(table.id, id)).run();
      db.update(table).set({ name: clean }).where(eq(table.id, other.id)).run();
    } else db.update(table).set({ name: clean, slug }).where(eq(table.id, id)).run();
    return { ok: true };
  });
}

export const deleteTerm = (db: Db, type: Taxonomy, id: number): void =>
  void db.delete(TABLES[type].table).where(eq(TABLES[type].table.id, id)).run();
