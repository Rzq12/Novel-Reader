import { and, eq } from 'drizzle-orm';
import { getDb, type Db } from './db/client';
import { chapters, novels } from './db/schema';
import { getEnv } from './env';
import { getImport, startUpload, stepUpload } from './imports';
import { MAX_CHAPTER_CHARS, readFileName } from './manuscript';
import { ImageError, MAX_UPLOAD, storeImage } from './media';
import { canUseContent, NO_CONTENT, RIGHTS } from './rights';
import { addPage, saveChapter } from './works';

export class UploadError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/** Membaca isi permintaan sambil menghitung ukurannya, supaya kiriman raksasa dihentikan sebelum memenuhi memori. */
export async function readBody(req: Request, limit = MAX_UPLOAD): Promise<Buffer> {
  const tooBig = () => new UploadError(`Berkas lebih besar dari ${Math.round(limit / 1_048_576)} MB.`, 413);
  if (Number(req.headers.get('content-length') ?? 0) > limit) throw tooBig();
  if (!req.body) throw new UploadError('Berkasnya kosong.');
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of req.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > limit) throw tooBig();
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export interface UploadPlan {
  novelId: number;
  total: number;
  /** Untuk komik: bab tujuan. Bab yang belum ada dibuat sebagai draf. */
  number?: number;
  title?: string;
}

/** Membuka unggahan: memeriksa izin, menyiapkan bab komik, dan mencatatnya di daftar impor. */
export function openUpload(db: Db, plan: UploadPlan, userId: number, now: Date): { id: number; chapterId: number | null } {
  const novel = db.select().from(novels).where(eq(novels.id, plan.novelId)).get();
  if (!novel || novel.deletedAt !== null) throw new UploadError('Karya tidak ditemukan.', 404);
  if (!canUseContent(novel)) throw new UploadError(NO_CONTENT, 403);
  if (novel.kind === 'novel') {
    const id = startUpload(db, { kind: 'teks', label: `Naskah ${novel.title}`, total: plan.total, novelId: novel.id, chapterId: null }, userId, now);
    return { id, chapterId: null };
  }
  if (plan.number === undefined) throw new UploadError('Tulis nomor babnya.');
  const existing = db
    .select({ id: chapters.id })
    .from(chapters)
    .where(and(eq(chapters.novelId, novel.id), eq(chapters.number, plan.number)))
    .get();
  const saved = existing ?? saveChapter(db, novel.id, null, { number: plan.number, title: plan.title ?? '' }, now);
  if ('errors' in saved) throw new UploadError(Object.values(saved.errors)[0] ?? 'Bab gagal dibuat.');
  const label = `${novel.title}, bab ${plan.number}`;
  const id = startUpload(db, { kind: 'gambar', label, total: plan.total, novelId: novel.id, chapterId: saved.id }, userId, now);
  return { id, chapterId: saved.id };
}

/** Menyimpan satu berkas milik unggahan yang sedang berjalan. Hasil dan galatnya dicatat. */
export async function receiveFile(db: Db, dataDir: string, uploadId: number, name: string, data: Buffer, userId: number, now: Date) {
  const job = getImport(db, uploadId);
  if (!job || job.kind === 'metadata' || job.novelId === null) throw new UploadError('Unggahan tidak ditemukan.', 404);
  if (job.status !== 'berjalan') throw new UploadError('Unggahan ini sudah ditutup. Mulai unggahan baru.', 409);
  try {
    const result =
      job.kind === 'teks' ? receiveText(db, job.novelId, name, data, now) : await receivePage(db, dataDir, job.novelId, job.chapterId, name, data, userId, now);
    stepUpload(db, uploadId, now);
    return result;
  } catch (error) {
    if (!(error instanceof UploadError) && !(error instanceof ImageError)) throw error;
    stepUpload(db, uploadId, now, `${name.slice(0, 120)}: ${error.message}`);
    throw error instanceof UploadError ? error : new UploadError(error.message);
  }
}

function receiveText(db: Db, novelId: number, name: string, data: Buffer, now: Date) {
  if (!/\.(txt|md)$/i.test(name)) throw new UploadError('Pakai berkas .txt atau .md.');
  if (data.length > MAX_CHAPTER_CHARS * 4) throw new UploadError('Naskah bab ini terlalu panjang.');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    throw new UploadError('Berkas ini bukan teks UTF-8.');
  }
  const { number, title } = readFileName(name);
  if (number === null) throw new UploadError('Nama berkas harus memuat nomor bab, misalnya “012 - Judul.txt”.');
  const saved = saveChapter(db, novelId, null, { number, title, text }, now);
  if ('errors' in saved) throw new UploadError(Object.values(saved.errors)[0] ?? 'Bab gagal disimpan.');
  return { chapterId: saved.id, number };
}

async function receivePage(db: Db, dataDir: string, novelId: number, chapterId: number | null, name: string, data: Buffer, userId: number, now: Date) {
  const novel = db.select().from(novels).where(eq(novels.id, novelId)).get();
  // Izin bisa dicabut di tengah unggahan.
  if (!novel || !canUseContent(novel)) throw new UploadError(NO_CONTENT, 403);
  if (chapterId === null) throw new UploadError('Bab tujuan sudah dihapus.', 404);
  const license = novel.license || RIGHTS[novel.rights].label;
  const image = await storeImage(db, dataDir, data, { userId, origin: name.slice(0, 200), license }, now);
  const added = addPage(db, chapterId, image.id);
  if ('error' in added) throw new UploadError(added.error);
  return { hash: image.hash };
}

/** Mengubah galat unggahan menjadi jawaban JSON. Galat lain diteruskan supaya tercatat di server. */
export async function answer(work: () => unknown): Promise<Response> {
  try {
    return Response.json(await work());
  } catch (error) {
    if (error instanceof UploadError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof ImageError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}

export const uploadContext = () => ({ db: getDb(), dataDir: getEnv().DATA_DIR, now: new Date() });
