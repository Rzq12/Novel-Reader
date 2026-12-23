import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, novels } from '@/lib/db/schema';
import { getImport } from '@/lib/imports';
import { answer, openUpload, readBody, receiveFile, UploadError } from '@/lib/upload';
import { listPages } from '@/lib/works';
import { OWNER, seedChapters, seedNovel, T0, testDb } from '../helpers/db';

let db: Db;
let dir: string;
beforeEach(() => {
  db = testDb();
  dir = mkdtempSync(path.join(tmpdir(), 'novel-unggah-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const LICENSED = { rights: 'berizin', rightsNote: 'Izin uji.' } as const;
const refusal = async (work: () => unknown) => {
  try {
    await work();
  } catch (error) {
    if (error instanceof UploadError) return [error.status, error.message];
    throw error;
  }
  return null;
};
const send = (id: number, name: string, data: Buffer | string) => receiveFile(db, dir, id, name, Buffer.from(data), OWNER.id, T0);
const png = (color: string) => sharp({ create: { width: 60, height: 80, channels: 3, background: color } }).png().toBuffer();

test('karya tanpa izin, terhapus, atau tidak ada menolak unggahan', async () => {
  const open = (novelId: number) => () => openUpload(db, { novelId, total: 1 }, OWNER.id, T0);
  const unverified = seedNovel(db, 'a', { rights: 'belum_diverifikasi' });
  const deleted = seedNovel(db, 'b', { ...LICENSED, deletedAt: T0.getTime() });
  expect(await refusal(open(unverified))).toHaveProperty('0', 403);
  expect(await refusal(open(deleted))).toEqual([404, 'Karya tidak ditemukan.']);
  expect(await refusal(open(999))).toEqual([404, 'Karya tidak ditemukan.']);
});

test('naskah: tiap berkas menjadi draf, kegagalan dicatat tanpa menghentikan yang lain', async () => {
  const novelId = seedNovel(db, 'a', LICENSED);
  seedChapters(db, novelId, [1]);
  const { id } = openUpload(db, { novelId, total: 5 }, OWNER.id, T0);
  expect(await send(id, '002 - Malam.txt', 'Satu.\n\nDua.')).toMatchObject({ number: 2 });
  expect(await refusal(() => send(id, '1.txt', 'Isi.'))).toEqual([400, 'Bab 1 sudah ada.']);
  expect(await refusal(() => send(id, '003.exe', 'Isi.'))).toEqual([400, 'Pakai berkas .txt atau .md.']);
  expect(await refusal(() => send(id, '004.txt', Buffer.from([0xff, 0xfe, 0x00])))).toEqual([400, 'Berkas ini bukan teks UTF-8.']);
  expect(await refusal(() => send(id, 'tanpa nomor.txt', 'Isi.'))).toHaveProperty('0', 400);
  const saved = db.select().from(chapters).where(eq(chapters.number, 2)).get();
  expect(saved).toMatchObject({ titleSrc: 'Malam', paragraphsSrc: ['Satu.', 'Dua.'], visibility: 'draf' });
  expect(getImport(db, id)).toMatchObject({ status: 'gagal', done: 5, error: expect.stringContaining('tanpa nomor.txt') });
  expect(await refusal(() => send(id, '006.txt', 'Isi.'))).toHaveProperty('0', 409);
});

test('halaman komik: bab dibuat sekali, dan berkas yang bukan gambar ditolak', async () => {
  const novelId = seedNovel(db, 'k', { ...LICENSED, kind: 'komik' });
  expect(await refusal(() => openUpload(db, { novelId, total: 1 }, OWNER.id, T0))).toEqual([400, 'Tulis nomor babnya.']);
  const first = openUpload(db, { novelId, total: 2, number: 4, title: 'Hujan' }, OWNER.id, T0);
  await send(first.id, '1.png', await png('#112233'));
  expect(await refusal(() => send(first.id, '2.png', '<svg onload="alert(1)"/>'))).toHaveProperty('0', 400);
  const again = openUpload(db, { novelId, total: 1, number: 4 }, OWNER.id, T0);
  expect(again.chapterId).toBe(first.chapterId);
  await send(again.id, '2.png', await png('#445566'));
  expect(listPages(db, first.chapterId!)).toHaveLength(2);
});

test('izin yang dicabut di tengah unggahan langsung berlaku', async () => {
  const novelId = seedNovel(db, 'k', { ...LICENSED, kind: 'komik' });
  const { id, chapterId } = openUpload(db, { novelId, total: 2, number: 1 }, OWNER.id, T0);
  await send(id, '1.png', await png('#112233'));
  db.update(novels).set({ rights: 'belum_diverifikasi' }).run();
  expect(await refusal(async () => send(id, '2.png', await png('#445566')))).toHaveProperty('0', 403);
  expect(listPages(db, chapterId!)).toHaveLength(1);
});

test('isi permintaan dihentikan begitu melewati batas, walau ukurannya tidak disebut', async () => {
  let pulled = 0;
  const endless = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new Uint8Array(1024));
    },
  });
  const post = (body: BodyInit | null, headers = {}) => new Request('http://localhost/x', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);
  expect(await refusal(() => readBody(post(endless), 4096))).toHaveProperty('0', 413);
  expect(pulled).toBeLessThan(10);
  expect(await refusal(() => readBody(post('abc', { 'content-length': '9999' }), 100))).toHaveProperty('0', 413);
  expect(await refusal(() => readBody(post(null)))).toEqual([400, 'Berkasnya kosong.']);
  expect((await readBody(post('abc'))).toString()).toBe('abc');
});

test('galat unggahan menjadi jawaban JSON, galat lain tetap diteruskan', async () => {
  const res = await answer(() => {
    throw new UploadError('Tidak boleh.', 403);
  });
  expect([res.status, await res.json()]).toEqual([403, { error: 'Tidak boleh.' }]);
  await expect(answer(() => Promise.reject(new Error('disk penuh')))).rejects.toThrow('disk penuh');
});
