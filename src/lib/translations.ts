import { and, asc, desc, eq, inArray, isNull, max, ne, sql } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import { chapters, glossaryTerms, novels, translations, users, type Quality, type TranslationState } from './db/schema';
import { enqueue } from './jobs/queue';
import { canTranslate, NO_TRANSLATION, READER_RIGHTS } from './rights';
import { plainText } from './text/inline';

type Result = { ok: true } | { error: string };

export interface TranslationDraft {
  title: string;
  paragraphs: string[];
  provider: string;
  model: string | null;
}

/** Pemeriksaan otomatis sebelum ditinjau manusia. Peringatan tidak memblokir, tetapi paragraf yang hilang memblokir. */
export function assess(source: string[], translated: string[], terms: { source: string; target: string }[] = []): Quality {
  const size = (list: string[]) => list.reduce((sum, p) => sum + plainText(p).length, 0);
  const length = size(source) === 0 ? 0 : Math.round((size(translated) / size(source)) * 100);
  const warnings: string[] = [];
  if (source.length !== translated.length) warnings.push(`Jumlah paragraf berbeda: ${source.length} asli, ${translated.length} hasil.`);
  const empty = translated.filter((p, i) => !plainText(p).trim() && plainText(source[i] ?? '').trim()).length;
  if (empty > 0) warnings.push(`${empty} paragraf kosong.`);
  if (length > 0 && (length < 70 || length > 180)) warnings.push(`Panjang hasil ${length}% dari aslinya.`);
  const from = source.join('\n').toLowerCase();
  const to = translated.join('\n').toLowerCase();
  const lost = terms.filter((t) => from.includes(t.source.toLowerCase()) && !to.includes(t.target.toLowerCase()));
  if (lost.length > 0)
    warnings.push(`Istilah tidak memakai padanan baku: ${lost.slice(0, 5).map((t) => t.target).join(', ')}${lost.length > 5 ? ', dan lainnya' : ''}.`);
  return { source: source.length, translated: translated.length, length, warnings };
}

const complete = (quality: Quality, paragraphs: string[]): boolean =>
  quality.source === quality.translated && paragraphs.length > 0 && paragraphs.every((p) => p.trim() !== '');

/** Menyimpan versi baru untuk ditinjau. Versi yang sudah terbit tetap dipakai pembaca sampai versi ini disetujui. */
export function addTranslation(db: Db, chapterId: number, draft: TranslationDraft, now: Date): number {
  return writeTx(db, () => {
    const chapter = db.select().from(chapters).where(eq(chapters.id, chapterId)).get()!;
    const terms = db
      .select({ source: glossaryTerms.source, target: glossaryTerms.target })
      .from(glossaryTerms)
      .where(and(eq(glossaryTerms.novelId, chapter.novelId), inArray(glossaryTerms.kind, ['tokoh', 'tempat'])))
      .all();
    const { last } = db.select({ last: max(translations.version) }).from(translations).where(eq(translations.chapterId, chapterId)).get()!;
    db.update(translations)
      .set({ state: 'arsip' })
      .where(and(eq(translations.chapterId, chapterId), eq(translations.state, 'tinjau')))
      .run();
    const { id } = db
      .insert(translations)
      .values({
        chapterId,
        version: (last ?? 0) + 1,
        ...draft,
        quality: assess(chapter.paragraphsSrc ?? [], draft.paragraphs, terms),
        createdAt: now.getTime(),
      })
      .returning({ id: translations.id })
      .get();
    if (chapter.translationState !== 'terbit') use(db, chapterId, draft, 'tinjau', now);
    else db.update(chapters).set({ translateError: null }).where(eq(chapters.id, chapterId)).run();
    return id;
  });
}

function use(
  db: Db,
  chapterId: number,
  version: { title: string; paragraphs: string[]; model: string | null },
  state: 'tinjau' | 'terbit',
  now: Date,
): void {
  db.update(chapters)
    .set({
      titleId: version.title,
      paragraphsId: version.paragraphs,
      model: version.model,
      translationState: state,
      translateError: null,
      translatedAt: now.getTime(),
    })
    .where(eq(chapters.id, chapterId))
    .run();
}

const find = (db: Db, id: number) =>
  db
    .select({ version: translations, chapter: chapters, novel: novels })
    .from(translations)
    .innerJoin(chapters, eq(chapters.id, translations.chapterId))
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(eq(translations.id, id))
    .get();

/** Menyetujui satu versi dan menampilkannya ke pembaca. Versi yang tidak lengkap ditolak. */
export function publishTranslation(db: Db, id: number, reviewer: number, now: Date): Result {
  return writeTx(db, () => {
    const row = find(db, id);
    if (!row) return { error: 'Versi terjemahan ini tidak ada.' };
    if (!canTranslate(row.novel)) return { error: NO_TRANSLATION };
    const { version } = row;
    if (version.state === 'ditolak') return { error: 'Versi ini sudah ditolak.' };
    if (!complete(version.quality, version.paragraphs)) return { error: 'Terjemahan belum lengkap, jadi belum bisa diterbitkan.' };
    db.update(translations)
      .set({ state: 'arsip' })
      .where(and(eq(translations.chapterId, version.chapterId), ne(translations.id, id), inArray(translations.state, ['terbit', 'tinjau'])))
      .run();
    db.update(translations)
      .set({ state: 'terbit', reviewedBy: reviewer, reviewedAt: now.getTime() })
      .where(eq(translations.id, id))
      .run();
    use(db, version.chapterId, version, 'terbit', now);
    return { ok: true };
  });
}

/** Menolak satu versi. Kalau versi itu sedang dipakai, bab kembali ke teks aslinya. */
export function rejectTranslation(db: Db, id: number, reviewer: number, note: string, now: Date): Result {
  return writeTx(db, () => {
    const row = find(db, id);
    if (!row) return { error: 'Versi terjemahan ini tidak ada.' };
    const { version, chapter } = row;
    const inUse = version.state === 'terbit' || (version.state === 'tinjau' && chapter.translationState === 'tinjau');
    db.update(translations)
      .set({ state: 'ditolak', reviewedBy: reviewer, reviewedAt: now.getTime(), reviewNote: note.trim().slice(0, 1000) })
      .where(eq(translations.id, id))
      .run();
    if (inUse)
      db.update(chapters)
        .set({
          titleId: null,
          paragraphsId: null,
          translationState: null,
          model: null,
          translatedAt: null,
          // Tanpa keterangan ini, bab langsung masuk antrean lagi saat dibuka.
          translateError: 'Terjemahan sebelumnya ditolak saat ditinjau.',
        })
        .where(eq(chapters.id, chapter.id))
        .run();
    return { ok: true };
  });
}

/** Menyetujui semua versi yang lengkap dan tanpa peringatan di satu karya. */
export function publishClean(db: Db, novelId: number, reviewer: number, now: Date): { published: number; left: number } {
  const waiting = listReviews(db, { novelId, limit: 5000 });
  let published = 0;
  for (const item of waiting)
    if (item.quality.warnings.length === 0 && 'ok' in publishTranslation(db, item.id, reviewer, now)) published++;
  return { published, left: waiting.length - published };
}

/** Menerjemahkan ulang bab yang sudah punya terjemahan. */
export function requestTranslation(db: Db, chapterId: number): Result {
  return writeTx(db, () => {
    const row = db
      .select({ novel: novels, source: chapters.paragraphsSrc })
      .from(chapters)
      .innerJoin(novels, eq(novels.id, chapters.novelId))
      .where(eq(chapters.id, chapterId))
      .get();
    if (!row) return { error: 'Bab tidak ditemukan.' };
    if (!canTranslate(row.novel)) return { error: NO_TRANSLATION };
    if (!row.source) return { error: 'Teks asli bab ini belum ada.' };
    db.update(chapters).set({ translateError: null }).where(eq(chapters.id, chapterId)).run();
    enqueue(db, { type: 'translate_chapter', targetId: chapterId, priority: 0, payload: { again: true } });
    return { ok: true };
  });
}

/** Menerjemahkan semua bab yang belum punya terjemahan. Batas harian tetap berlaku. */
export function requestAll(db: Db, novelId: number): { queued: number } | { error: string } {
  const novel = db.select().from(novels).where(eq(novels.id, novelId)).get();
  if (!novel || !canTranslate(novel)) return { error: NO_TRANSLATION };
  return writeTx(db, () => {
    const waiting = db
      .select({ id: chapters.id })
      .from(chapters)
      .where(and(eq(chapters.novelId, novelId), isNull(chapters.paragraphsId), sql`${chapters.paragraphsSrc} is not null`))
      .orderBy(asc(chapters.number))
      .all();
    for (const { id } of waiting) {
      db.update(chapters).set({ translateError: null }).where(eq(chapters.id, id)).run();
      enqueue(db, { type: 'translate_chapter', targetId: id, priority: 2 });
    }
    return { queued: waiting.length };
  });
}

export interface Review {
  id: number;
  chapterId: number;
  novelId: number;
  novelTitle: string;
  number: number;
  title: string;
  version: number;
  model: string | null;
  provider: string;
  quality: Quality;
  createdAt: number;
}

/** Hanya karya yang isinya terbuka bagi pembaca. Terjemahan karya lain tidak akan sampai ke mereka. */
export const listReviews = (db: Db, { novelId, limit = 100 }: { novelId?: number; limit?: number } = {}): Review[] =>
  db
    .select({
      id: translations.id,
      chapterId: chapters.id,
      novelId: novels.id,
      novelTitle: novels.title,
      number: chapters.number,
      title: translations.title,
      version: translations.version,
      model: translations.model,
      provider: translations.provider,
      quality: translations.quality,
      createdAt: translations.createdAt,
    })
    .from(translations)
    .innerJoin(chapters, eq(chapters.id, translations.chapterId))
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(and(eq(translations.state, 'tinjau'), inArray(novels.rights, READER_RIGHTS), isNull(novels.deletedAt), novelId ? eq(novels.id, novelId) : undefined))
    .orderBy(asc(novels.title), asc(chapters.number))
    .limit(limit)
    .all();

export interface VersionInfo {
  id: number;
  version: number;
  state: TranslationState;
  title: string;
  paragraphs: string[];
  provider: string;
  model: string | null;
  quality: Quality;
  reviewNote: string;
  reviewer: string | null;
  reviewedAt: number | null;
  createdAt: number;
}

export const listVersions = (db: Db, chapterId: number): VersionInfo[] =>
  db
    .select({
      id: translations.id,
      version: translations.version,
      state: translations.state,
      title: translations.title,
      paragraphs: translations.paragraphs,
      provider: translations.provider,
      model: translations.model,
      quality: translations.quality,
      reviewNote: translations.reviewNote,
      reviewer: users.displayName,
      reviewedAt: translations.reviewedAt,
      createdAt: translations.createdAt,
    })
    .from(translations)
    .leftJoin(users, eq(users.id, translations.reviewedBy))
    .where(eq(translations.chapterId, chapterId))
    .orderBy(desc(translations.version))
    .all();
