import { and, asc, desc, eq, or, sql } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import {
  chapters,
  contentSources,
  importJobs,
  importLogs,
  novelBookmarks,
  novelGenres,
  novelPeople,
  novels,
  type ImportDraft,
  type ImportStatus,
  type Rights,
} from './db/schema';
import { enqueue } from './jobs/queue';
import { READER_RIGHTS } from './rights';
import { normalizeNovelUrl } from './sources/hangulplanet/url';
import { leastUsedHue, setGenres, setPeople, setTags } from './works';

export type ImportJob = typeof importJobs.$inferSelect;
type Level = 'info' | 'peringatan' | 'galat';
type Result<T = object> = ({ ok: true } & T) | { error: string };

export const MAX_LINKS = 25;

export function logImport(db: Db, importId: number, level: Level, message: string, now: Date): void {
  db.insert(importLogs).values({ importId, level, message: message.slice(0, 500), at: now.getTime() }).run();
}

export const getImport = (db: Db, id: number): ImportJob | null =>
  (Number.isSafeInteger(id) && db.select().from(importJobs).where(eq(importJobs.id, id)).get()) || null;

const patch = (db: Db, id: number, values: Partial<typeof importJobs.$inferInsert>, now: Date): void =>
  void db.update(importJobs).set({ ...values, updatedAt: now.getTime() }).where(eq(importJobs.id, id)).run();

export interface Submitted {
  link: string;
  outcome: 'antre' | 'duplikat' | 'ditolak';
  message: string;
  importId?: number;
  novelId?: number;
}

/** Memasukkan tautan ke antrean impor metadata. Karya yang sudah ada dikenali dari pengenal di sumbernya. */
export function submitImports(db: Db, text: string, userId: number, now: Date): Submitted[] {
  const links = [...new Set(text.split(/\s+/).map((l) => l.trim()).filter(Boolean))].slice(0, MAX_LINKS);
  const source = db.select().from(contentSources).where(eq(contentSources.slug, 'hangulplanet')).get();
  return links.map((link): Submitted => {
    const url = normalizeNovelUrl(link);
    if (!url || !source) return { link, outcome: 'ditolak', message: 'Tautan ini bukan halaman novel HangulPlanet.' };
    if (!source.enabled) return { link, outcome: 'ditolak', message: 'Sumber HangulPlanet sedang dimatikan.' };
    const externalId = url.split('/').at(-1)!;
    return writeTx(db, (): Submitted => {
      const known = db
        .select({ id: novels.id, deletedAt: novels.deletedAt })
        .from(novels)
        .where(or(and(eq(novels.sourceId, source.id), eq(novels.externalId, externalId)), eq(novels.sourceUrl, url)))
        .get();
      if (known)
        return {
          link,
          outcome: 'duplikat',
          novelId: known.id,
          message: known.deletedAt === null ? 'Karya ini sudah ada.' : 'Karya ini ada di Sampah. Pulihkan dari sana.',
        };
      const open = db
        .select({ id: importJobs.id })
        .from(importJobs)
        .where(
          and(
            eq(importJobs.sourceId, source.id),
            eq(importJobs.externalId, externalId),
            sql`${importJobs.kind} = 'metadata' and ${importJobs.status} in ('antre', 'berjalan', 'tinjau')`,
          ),
        )
        .get();
      if (open) return { link, outcome: 'duplikat', importId: open.id, message: 'Tautan ini sudah ada di antrean impor.' };
      const words = externalId.replaceAll('-', ' ');
      const { id } = db
        .insert(importJobs)
        .values({
          kind: 'metadata',
          sourceId: source.id,
          externalId,
          url,
          label: words.charAt(0).toUpperCase() + words.slice(1),
          createdBy: userId,
          createdAt: now.getTime(),
          updatedAt: now.getTime(),
        })
        .returning({ id: importJobs.id })
        .get();
      logImport(db, id, 'info', 'Masuk antrean.', now);
      enqueue(db, { type: 'import_novel', targetId: id, priority: 1 }, now);
      return { link, outcome: 'antre', importId: id, message: 'Masuk antrean.' };
    });
  });
}

export const markImport = {
  running(db: Db, id: number, now: Date): void {
    db.update(importJobs)
      .set({ status: 'berjalan', error: null, attempts: sql`${importJobs.attempts} + 1`, updatedAt: now.getTime() })
      .where(eq(importJobs.id, id))
      .run();
    logImport(db, id, 'info', 'Mengambil metadata dari sumber.', now);
  },
  progress: (db: Db, id: number, done: number, total: number, now: Date): void => patch(db, id, { done, total }, now),
  ready(db: Db, id: number, draft: ImportDraft, now: Date): void {
    patch(db, id, { status: 'tinjau', draft, label: draft.title }, now);
    logImport(db, id, 'info', `Metadata dan ${draft.chapters.length} tautan bab siap ditinjau.`, now);
    if (draft.skipped > 0) logImport(db, id, 'peringatan', `${draft.skipped} bab dilewati karena format alamatnya tidak dikenal.`, now);
  },
  failed(db: Db, id: number, message: string, now: Date): void {
    patch(db, id, { status: 'gagal', error: message }, now);
    logImport(db, id, 'galat', message, now);
  },
};

export function retryImport(db: Db, id: number, now: Date): Result {
  return writeTx(db, () => {
    const job = getImport(db, id);
    if (job?.kind !== 'metadata' || (job.status !== 'gagal' && job.status !== 'ditolak')) return { error: 'Impor ini tidak bisa diulang.' };
    const again = db
      .select({ id: importJobs.id })
      .from(importJobs)
      .where(
        and(
          eq(importJobs.externalId, job.externalId ?? ''),
          sql`${importJobs.kind} = 'metadata' and ${importJobs.status} in ('antre', 'berjalan', 'tinjau')`,
        ),
      )
      .get();
    if (again) return { error: 'Tautan yang sama sudah ada di antrean lain.' };
    patch(db, id, { status: 'antre', error: null, done: 0, total: 0, draft: null }, now);
    logImport(db, id, 'info', 'Diulang oleh admin.', now);
    enqueue(db, { type: 'import_novel', targetId: id, priority: 0 }, now);
    return { ok: true };
  });
}

export function rejectImport(db: Db, id: number, userId: number, now: Date): Result {
  return writeTx(db, () => {
    const job = getImport(db, id);
    if (job?.status !== 'tinjau') return { error: 'Impor ini tidak sedang menunggu tinjauan.' };
    patch(db, id, { status: 'ditolak', reviewedBy: userId }, now);
    logImport(db, id, 'info', 'Ditolak saat ditinjau.', now);
    return { ok: true };
  });
}

/**
 * Menerima hasil impor sebagai karya baru. Hanya metadata dan tautan bab yang masuk. Isi babnya tidak
 * diambil sampai status izinnya membolehkan, di sini atau nanti di halaman karya.
 */
export function approveImport(
  db: Db,
  id: number,
  userId: number,
  publish: boolean,
  now: Date,
  rights: Extract<Rights, 'belum_diverifikasi' | 'bacaan_pribadi'> = 'belum_diverifikasi',
): Result<{ novelId: number }> {
  return writeTx(db, () => {
    const job = getImport(db, id);
    if (job?.status !== 'tinjau' || !job.draft) return { error: 'Impor ini tidak sedang menunggu tinjauan.' };
    const taken = db.select({ id: novels.id }).from(novels).where(eq(novels.sourceUrl, job.url ?? '')).get();
    if (taken) return { error: `Karya ini sudah ada dengan nomor ${taken.id}.` };
    const { draft } = job;
    const at = now.getTime();
    const { id: novelId } = db
      .insert(novels)
      .values({
        title: draft.title,
        titleAlt: draft.titleAlt,
        titleOriginal: draft.titleOriginal,
        synopsis: draft.synopsis,
        status: draft.status,
        releaseYear: draft.releaseYear,
        hue: leastUsedHue(db),
        sourceId: job.sourceId,
        externalId: job.externalId,
        sourceUrl: job.url,
        rights,
        visibility: publish ? 'terbit' : 'draf',
        publishedAt: publish ? at : null,
        lastCheckedAt: at,
        createdAt: at,
        updatedAt: at,
      })
      .returning({ id: novels.id })
      .get();
    setPeople(db, novelId, 'penulis', draft.authors);
    setPeople(db, novelId, 'ilustrator', draft.artists);
    setGenres(db, novelId, draft.genres);
    setTags(db, novelId, draft.tags);
    addChapterLinks(db, novelId, draft.chapters, now);
    db.insert(novelBookmarks).values({ userId, novelId, createdAt: at }).run();
    patch(db, id, { status: 'selesai', reviewedBy: userId, novelId, draft: null }, now);
    logImport(db, id, 'info', publish ? 'Disetujui dan diterbitkan.' : 'Disetujui sebagai draf.', now);
    return { ok: true, novelId };
  });
}

/** Menambahkan tautan bab yang belum ada. Mengembalikan jumlah bab baru. */
export function addChapterLinks(db: Db, novelId: number, links: ImportDraft['chapters'], now: Date): number {
  let added = 0;
  for (const { number, title, url } of links)
    added += db
      .insert(chapters)
      .values({ novelId, number, titleSrc: title, url, publishedAt: now.getTime(), createdAt: now.getTime() })
      .onConflictDoNothing()
      .run().changes;
  return added;
}

/** Melengkapi kolom yang masih kosong. Isian yang sudah ada tidak ditimpa, karena bisa jadi hasil suntingan admin. */
export function fillMetadata(db: Db, novelId: number, info: Omit<ImportDraft, 'chapters' | 'skipped' | 'releaseYear'>): void {
  const novel = db.select().from(novels).where(eq(novels.id, novelId)).get();
  if (!novel) return;
  db.update(novels)
    .set({
      titleAlt: novel.titleAlt ?? info.titleAlt,
      titleOriginal: novel.titleOriginal ?? info.titleOriginal,
      synopsis: novel.synopsis || info.synopsis,
      status: info.status ?? novel.status,
    })
    .where(eq(novels.id, novelId))
    .run();
  const has = (table: typeof novelPeople | typeof novelGenres) =>
    db.select({ id: table.novelId }).from(table).where(eq(table.novelId, novelId)).get() !== undefined;
  if (!has(novelPeople)) {
    setPeople(db, novelId, 'penulis', info.authors);
    setPeople(db, novelId, 'ilustrator', info.artists);
  }
  if (!has(novelGenres)) setGenres(db, novelId, info.genres);
}

/** Mencatat unggahan bab, supaya kemajuan dan galatnya terlihat di tempat yang sama dengan impor lain. */
export function startUpload(
  db: Db,
  upload: { kind: 'teks' | 'gambar'; label: string; total: number; novelId: number; chapterId: number | null },
  userId: number,
  now: Date,
): number {
  const source = db.select({ id: contentSources.id }).from(contentSources).where(eq(contentSources.slug, 'unggahan')).get();
  const { id } = db
    .insert(importJobs)
    .values({
      ...upload,
      sourceId: source?.id ?? null,
      status: 'berjalan',
      attempts: 1,
      createdBy: userId,
      createdAt: now.getTime(),
      updatedAt: now.getTime(),
    })
    .returning({ id: importJobs.id })
    .get();
  logImport(db, id, 'info', `Unggahan dimulai, ${upload.total} berkas.`, now);
  return id;
}

export function stepUpload(db: Db, id: number, now: Date, failure?: string): void {
  writeTx(db, () => {
    const job = getImport(db, id);
    if (!job || job.kind === 'metadata' || job.status !== 'berjalan') return;
    if (failure) logImport(db, id, 'galat', failure, now);
    const done = job.done + 1;
    const error = failure ?? job.error;
    const ended = done >= job.total;
    patch(db, id, { done, error, ...(ended && { status: error ? 'gagal' : 'selesai' }) }, now);
    if (ended) logImport(db, id, 'info', error ? 'Selesai dengan galat.' : 'Semua berkas tersimpan sebagai draf.', now);
  });
}

export const IMPORT_STATUS: Record<ImportStatus, string> = {
  antre: 'Antre',
  berjalan: 'Berjalan',
  tinjau: 'Perlu ditinjau',
  selesai: 'Selesai',
  ditolak: 'Ditolak',
  gagal: 'Gagal',
};

export const listImports = (db: Db, status?: ImportStatus, limit = 100) =>
  db
    .select({
      id: importJobs.id,
      kind: importJobs.kind,
      label: importJobs.label,
      url: importJobs.url,
      status: importJobs.status,
      done: importJobs.done,
      total: importJobs.total,
      attempts: importJobs.attempts,
      error: importJobs.error,
      novelId: importJobs.novelId,
      source: contentSources.name,
      createdAt: importJobs.createdAt,
      updatedAt: importJobs.updatedAt,
    })
    .from(importJobs)
    .leftJoin(contentSources, eq(contentSources.id, importJobs.sourceId))
    .where(status && eq(importJobs.status, status))
    .orderBy(desc(importJobs.id))
    .limit(limit)
    .all();

export const listLogs = (db: Db, importId: number) =>
  db.select().from(importLogs).where(eq(importLogs.importId, importId)).orderBy(asc(importLogs.id)).limit(500).all();

export const listSources = (db: Db) =>
  db
    .select({
      id: contentSources.id,
      slug: contentSources.slug,
      name: contentSources.name,
      baseUrl: contentSources.baseUrl,
      automatic: contentSources.automatic,
      enabled: contentSources.enabled,
      terms: contentSources.terms,
      reviewedAt: contentSources.reviewedAt,
      works: sql<number>`(select count(*) from novels n where n.source_id = ${contentSources}.id and n.deleted_at is null)`,
    })
    .from(contentSources)
    .orderBy(asc(contentSources.id))
    .all();

export function saveSource(db: Db, id: number, input: { terms: string; enabled: boolean }, now: Date): void {
  db.update(contentSources)
    .set({ terms: input.terms.trim().slice(0, 2000), enabled: input.enabled, reviewedAt: now.getTime() })
    .where(eq(contentSources.id, id))
    .run();
}

/** Angka ringkas untuk halaman depan admin. */
export function adminCounts(db: Db) {
  const n = (query: ReturnType<typeof sql>) => db.get<{ n: number }>(query).n;
  return {
    novels: n(sql`select count(*) n from novels where kind = 'novel' and deleted_at is null`),
    comics: n(sql`select count(*) n from novels where kind = 'komik' and deleted_at is null`),
    drafts: n(sql`select count(*) n from novels where visibility = 'draf' and deleted_at is null`),
    unverified: n(sql`select count(*) n from novels where rights = 'belum_diverifikasi' and deleted_at is null`),
    imports: n(sql`select count(*) n from import_jobs where status = 'tinjau'`),
    failedImports: n(sql`select count(*) n from import_jobs where status = 'gagal'`),
    reviews: n(sql`select count(*) n from translations t join chapters c on c.id = t.chapter_id join novels n on n.id = c.novel_id where t.state = 'tinjau' and n.rights in ${READER_RIGHTS} and n.deleted_at is null`),
    users: n(sql`select count(*) n from users where disabled_at is null`),
    queued: n(sql`select count(*) n from jobs where status in ('queued', 'running')`),
  };
}

