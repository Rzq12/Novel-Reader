import type { Db } from '../../src/lib/db/client';
import { chapters, novels, readingProgress } from '../../src/lib/db/schema';
import { stopLane } from '../../src/lib/jobs/lanes';
import { saveSettings } from '../../src/lib/settings';

export const LONG_TITLE = 'Penyihir Akademi yang Menemukan Buku Tua dan Menolak Semua Tawaran Menjadi Pahlawan';

/** Rak dengan keadaan yang sulit: judul panjang, nomor empat digit, situs menolak, dan API key kosong. */
export function seedHardStates(db: Db, secret: string, baseUrl: string): void {
  saveSettings(db, secret, { baseUrl, mainModel: 'model-a', windowSize: 0 });
  const text = Array.from({ length: 12 }, (_, i) => `Seeded paragraph ${i + 1}. The old gate stayed shut all night long.`);
  const novel = (slug: string, title: string, hue: 'bata' | 'nila' | 'tembaga', total: number, read: number, notice: string | null) => {
    const { id } = db
      .insert(novels)
      .values({ title, synopsis: '', sourceType: 'hangulplanet', sourceUrl: `https://hangulplanet.com/novel/${slug}`, hue, notice, createdAt: 1 })
      .returning({ id: novels.id })
      .get();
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
      if (number === read) db.insert(readingProgress).values({ novelId: id, chapterId, paragraph: 0, updatedAt: total }).run();
    }
  };
  db.transaction(() => {
    novel('panjang', LONG_TITLE, 'bata', 1300, 1234, null);
    novel('sedang', 'Novel Kedua', 'nila', 143, 87, null);
    novel('kosong', 'Novel Tanpa Bab', 'tembaga', 0, 0, 'Belum ada bab yang bisa dibaca gratis di HangulPlanet.');
  });
  stopLane(db, 'source', 'HangulPlanet menolak permintaan (403).');
}
