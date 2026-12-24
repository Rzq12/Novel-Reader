import { eq } from 'drizzle-orm';
import { OWNER_ID } from '../../src/lib/auth/users';
import type { Db } from '../../src/lib/db/client';
import { chapters, contentSources, novelBookmarks, novels, readingProgress } from '../../src/lib/db/schema';
import { stopLane } from '../../src/lib/jobs/lanes';
import { saveSettings } from '../../src/lib/settings';

export const LONG_TITLE = 'Penyihir Akademi yang Menemukan Buku Tua dan Menolak Semua Tawaran Menjadi Pahlawan';

/** Pustaka dengan keadaan yang sulit: judul panjang, nomor empat digit, situs menolak, dan API key kosong. */
export function seedHardStates(db: Db, secret: string, baseUrl: string): void {
  saveSettings(db, secret, { baseUrl, mainModel: 'model-a', windowSize: 0, autoAll: false });
  const text = Array.from({ length: 12 }, (_, i) => `Seeded paragraph ${i + 1}. The old gate stayed shut all night long.`);
  const sourceId = db.select({ id: contentSources.id }).from(contentSources).where(eq(contentSources.slug, 'hangulplanet')).get()!.id;
  const novel = (slug: string, title: string, hue: 'bata' | 'nila' | 'tembaga', total: number, read: number, notice: string | null) => {
    const { id } = db
      .insert(novels)
      .values({
        title,
        synopsis: '',
        sourceId,
        externalId: slug,
        sourceUrl: `https://hangulplanet.com/novel/${slug}`,
        hue,
        notice,
        rights: 'berizin',
        rightsNote: 'Izin contoh untuk tes.',
        allowTranslation: true,
        visibility: 'terbit',
        createdAt: 1,
        updatedAt: total,
      })
      .returning({ id: novels.id })
      .get();
    db.insert(novelBookmarks).values({ userId: OWNER_ID, novelId: id, createdAt: total }).run();
    for (let number = 1; number <= total; number++) {
      const near = number >= read && number <= read + 1;
      const { id: chapterId } = db
        .insert(chapters)
        .values({
          novelId: id,
          number,
          titleSrc: `A Rather Long Chapter Title That Wraps On Phones ${number}`,
          url: `https://hangulplanet.com/novel/${slug}/chapter-${number}`,
          paragraphsSrc: near ? text : null,
          fetchError: number === read + 3 ? 'Isi bab tidak ditemukan di halaman HangulPlanet.' : null,
          translateError: number === read ? 'AI tidak menerjemahkan 3 dari 12 paragraf.' : null,
        })
        .returning({ id: chapters.id })
        .get();
      if (number === read)
        db.insert(readingProgress).values({ userId: OWNER_ID, novelId: id, chapterId, paragraph: 0, updatedAt: total }).run();
    }
  };
  db.transaction(() => {
    novel('panjang', LONG_TITLE, 'bata', 1300, 1234, null);
    novel('sedang', 'Novel Kedua', 'nila', 143, 87, null);
    novel('kosong', 'Novel Tanpa Bab', 'tembaga', 0, 0, 'Belum ada bab yang bisa dibaca gratis di HangulPlanet.');
  });
  stopLane(db, 'source', 'HangulPlanet menolak permintaan (403).');
}
