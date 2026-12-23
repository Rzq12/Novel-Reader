import { openDb, type Db } from '@/lib/db/client';
import { chapters, novels } from '@/lib/db/schema';

export const SECRET = 'rahasia-tes-minimal-tiga-puluh-dua-karakter';
export const T0 = new Date('2026-12-23T05:00:00Z');
export const addMinutes = (d: Date, n: number) => new Date(d.getTime() + n * 60_000);
export const addDays = (d: Date, n: number) => addMinutes(d, n * 1440);

export const testDb = (): Db => openDb(':memory:');

export function seedNovel(db: Db, slug = 'contoh'): number {
  return db
    .insert(novels)
    .values({
      title: `Novel ${slug}`,
      synopsis: '',
      sourceType: 'hangulplanet',
      sourceUrl: `https://hangulplanet.com/novel/${slug}`,
      hue: 'lumut',
      createdAt: T0.getTime(),
    })
    .returning({ id: novels.id })
    .get().id;
}

/** Menambah bab dan mengembalikan id tiap nomor. */
export function seedChapters(db: Db, novelId: number, numbers: number[], withText = true): Map<number, number> {
  const ids = new Map<number, number>();
  for (const number of numbers) {
    const row = db
      .insert(chapters)
      .values({
        novelId,
        number,
        titleSrc: `Chapter ${number}`,
        url: `https://hangulplanet.com/novel/contoh/chapter-${number}`,
        paragraphsSrc: withText ? [`Text of chapter ${number}.`] : null,
      })
      .returning({ id: chapters.id })
      .get();
    ids.set(number, row.id);
  }
  return ids;
}
