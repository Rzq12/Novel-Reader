import type { Rights } from './db/schema';

/**
 * Dasar penggunaan isi karya. `content`: isi (teks bab, gambar, terjemahan) boleh diambil dan disimpan.
 * `readers`: isinya juga boleh ditampilkan ke pembaca selain admin. Kalau tidak, pembaca hanya melihat
 * metadata dan tautan sumber.
 */
export const RIGHTS: Record<Rights, { label: string; help: string; content: boolean; readers: boolean }> = {
  belum_diverifikasi: { label: 'Belum diperiksa', help: 'Hanya metadata dan tautan ke sumber.', content: false, readers: false },
  tautan_saja: { label: 'Tautan saja', help: 'Sudah diperiksa, isinya tidak boleh disalin.', content: false, readers: false },
  bacaan_pribadi: {
    label: 'Bacaan pribadi',
    help: 'Bab diambil dan diterjemahkan, tetapi hanya admin yang bisa membacanya. Pembaca lain hanya melihat metadata.',
    content: true,
    readers: false,
  },
  berizin: { label: 'Berizin', help: 'Ada izin tertulis atau lisensi dari pemegang hak.', content: true, readers: true },
  milik_sendiri: { label: 'Milik sendiri', help: 'Karya milik pengelola situs ini.', content: true, readers: true },
  domain_publik: { label: 'Domain publik', help: 'Hak ciptanya sudah berakhir atau dilepas.', content: true, readers: true },
};

interface Permit {
  rights: Rights;
  allowTranslation: boolean;
  language: string;
}

/** Boleh diambil, disimpan, dan dibaca admin. Untuk pembaca lain pakai `canShowContent`. */
export const canUseContent = ({ rights }: Pick<Permit, 'rights'>): boolean => RIGHTS[rights].content;
export const canShowContent = ({ rights }: Pick<Permit, 'rights'>): boolean => RIGHTS[rights].readers;
export const canTranslate = (work: Permit): boolean =>
  canUseContent(work) && (work.allowTranslation || work.rights === 'bacaan_pribadi') && work.language !== 'id';
/** Tinjauan menjaga apa yang dilihat pembaca, jadi hanya untuk karya yang isinya terbuka bagi mereka. */
export const needsReview = canShowContent;
/** Untuk kueri: status izin yang membuka isi karya bagi pembaca. */
export const READER_RIGHTS = (Object.keys(RIGHTS) as Rights[]).filter((rights) => RIGHTS[rights].readers);

/** Kenapa bab karya ini tidak diambil dan tidak diterjemahkan. null kalau isinya boleh disimpan. */
export const missingPermit = (work: Pick<Permit, 'rights'>): string | null =>
  canUseContent(work) ? null : work.rights === 'tautan_saja' ? 'Karya ini berstatus tautan saja.' : 'Izin karya ini belum diperiksa.';

export const NO_CONTENT = 'Izin isi karya ini belum dicatat, jadi teksnya tidak diambil.';
export const NO_TRANSLATION = 'Izin menerjemahkan karya ini belum dicatat.';
