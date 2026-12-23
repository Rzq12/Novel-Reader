import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { and, eq, isNull, sql } from 'drizzle-orm';
import sharp, { type OutputInfo } from 'sharp';
import type { Db } from './db/client';
import { images } from './db/schema';

export const MAX_UPLOAD = 20 * 1024 * 1024;
const MAX_PIXELS = 60_000_000;
/** Batas ukuran satu sisi di format WebP. */
const MAX_SIDE = 16_383;
const MASTER_WIDTH = 1600;
/** Lebar yang boleh diminta lewat alamat gambar. */
export const WIDTHS = [160, 320, 640, 960, 1600] as const;
export type Width = (typeof WIDTHS)[number];

/** Hanya gambar diam yang umum. SVG ditolak karena bisa berisi skrip. */
const FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'heif']);

sharp.concurrency(1);
sharp.cache(false);

export class ImageError extends Error {}

const folderOf = (dataDir: string, hash: string) => path.join(dataDir, 'media', hash.slice(0, 2), hash);
const isHash = (value: string) => /^[0-9a-f]{64}$/.test(value);

/**
 * Memeriksa dan menyimpan gambar. Berkas aslinya tidak pernah disimpan atau dikirim balik: isinya dibuka,
 * lalu ditulis ulang sebagai WebP tanpa metadata, jadi muatan tersembunyi ikut terbuang.
 */
export async function storeImage(
  db: Db,
  dataDir: string,
  data: Buffer,
  info: { userId: number; origin: string; license: string },
  now: Date,
): Promise<typeof images.$inferSelect> {
  if (data.length === 0) throw new ImageError('Berkasnya kosong.');
  if (data.length > MAX_UPLOAD) throw new ImageError('Gambar lebih besar dari 20 MB.');
  const hash = createHash('sha256').update(data).digest('hex');
  const known = db.select().from(images).where(eq(images.hash, hash)).get();
  if (known && existsSync(path.join(folderOf(dataDir, hash), 'asli.webp'))) {
    // Dianggap baru lagi, supaya tidak dibersihkan sebelum sempat dipasang.
    db.update(images).set({ createdAt: now.getTime() }).where(eq(images.id, known.id)).run();
    return known;
  }

  let output: { data: Buffer; info: OutputInfo };
  try {
    const input = sharp(data, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
    const { format, width = 0, height = 0 } = await input.metadata();
    if (!format || !FORMATS.has(format)) throw new ImageError('Pakai gambar JPG, PNG, WebP, GIF, atau AVIF.');
    if (width < 32 || height < 32) throw new ImageError('Gambar terlalu kecil.');
    if (Math.round(height * Math.min(1, MASTER_WIDTH / width)) > MAX_SIDE)
      throw new ImageError('Gambar terlalu panjang. Potong menjadi beberapa bagian di bawah 16.000 piksel.');
    output = await input
      .rotate()
      .resize({ width: MASTER_WIDTH, withoutEnlargement: true })
      .webp({ quality: 90, effort: 4 })
      .toBuffer({ resolveWithObject: true });
  } catch (error) {
    if (error instanceof ImageError) throw error;
    throw new ImageError('Berkas ini tidak bisa dibaca sebagai gambar.');
  }

  const folder = folderOf(dataDir, hash);
  mkdirSync(folder, { recursive: true });
  await writeSafely(path.join(folder, 'asli.webp'), output.data);
  const values = {
    hash,
    width: output.info.width,
    height: output.info.height,
    bytes: output.data.length,
    origin: info.origin,
    license: info.license,
    uploadedBy: info.userId,
    createdAt: now.getTime(),
  };
  db.insert(images).values(values).onConflictDoNothing().run();
  return db.select().from(images).where(eq(images.hash, hash)).get()!;
}

async function writeSafely(target: string, data: Buffer): Promise<void> {
  const part = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.part`;
  await writeFile(part, data);
  await rename(part, target);
}

const making = new Map<string, Promise<Buffer>>();

/** Gambar dalam lebar tertentu. Dibuat sekali saat pertama diminta, lalu dipakai ulang. */
export async function readImage(dataDir: string, hash: string, width: number): Promise<Buffer | null> {
  if (!isHash(hash) || !WIDTHS.includes(width as Width)) return null;
  const folder = folderOf(dataDir, hash);
  const target = path.join(folder, `${width}.webp`);
  const ready = await readFile(target).catch(() => null);
  if (ready) return ready;
  const master = await readFile(path.join(folder, 'asli.webp')).catch(() => null);
  if (!master) return null;
  const key = `${hash}/${width}`;
  const running = making.get(key);
  if (running) return running;
  const work = (async () => {
    const { width: actual = 0 } = await sharp(master).metadata();
    // Gambar yang sudah cukup kecil dikirim apa adanya, supaya tidak tersimpan dua kali.
    if (actual <= width) return master;
    const data = await sharp(master).resize({ width }).webp({ quality: 82, effort: 4 }).toBuffer();
    await writeSafely(target, data);
    return data;
  })().finally(() => making.delete(key));
  making.set(key, work);
  return work;
}

/** Menghapus gambar yang tidak lagi dipakai sampul atau halaman mana pun. */
export async function removeUnused(db: Db, dataDir: string, now: Date): Promise<number> {
  const unused = db
    .select({ id: images.id, hash: images.hash })
    .from(images)
    .where(
      and(
        sql`not exists (select 1 from chapter_pages cp where cp.image_id = ${images.id})`,
        sql`not exists (select 1 from novels n where n.cover_id = ${images.id})`,
        // Gambar baru mungkin masih menunggu dipasang ke halamannya.
        sql`${images.createdAt} < ${now.getTime() - 3_600_000}`,
      ),
    )
    .all();
  for (const { id, hash } of unused) {
    db.delete(images).where(eq(images.id, id)).run();
    if (isHash(hash)) await rm(folderOf(dataDir, hash), { recursive: true, force: true });
  }
  return unused.length;
}

export const imageLibrary = (db: Db, limit = 60) =>
  db
    .select({
      id: images.id,
      hash: images.hash,
      width: images.width,
      height: images.height,
      bytes: images.bytes,
      origin: images.origin,
      license: images.license,
      createdAt: images.createdAt,
      covers: sql<number>`(select count(*) from novels n where n.cover_id = ${images}.id and ${isNull(sql`n.deleted_at`)})`,
      pages: sql<number>`(select count(*) from chapter_pages cp where cp.image_id = ${images}.id)`,
    })
    .from(images)
    .orderBy(sql`${images.id} desc`)
    .limit(limit)
    .all();
