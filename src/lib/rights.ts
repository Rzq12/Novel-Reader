import type { Rights } from './db/schema';

/**
 * Dasar penggunaan isi karya. Isi (teks bab, gambar, terjemahan) hanya boleh diambil, disimpan, dan
 * ditampilkan ke pembaca kalau `content` bernilai true. Selain itu yang tampil hanya metadata dan tautan sumber.
 */
export const RIGHTS: Record<Rights, { label: string; help: string; content: boolean }> = {
  belum_diverifikasi: { label: 'Belum diperiksa', help: 'Hanya metadata dan tautan ke sumber.', content: false },
  tautan_saja: { label: 'Tautan saja', help: 'Sudah diperiksa, isinya tidak boleh disalin.', content: false },
  berizin: { label: 'Berizin', help: 'Ada izin tertulis atau lisensi dari pemegang hak.', content: true },
  milik_sendiri: { label: 'Milik sendiri', help: 'Karya milik pengelola situs ini.', content: true },
  domain_publik: { label: 'Domain publik', help: 'Hak ciptanya sudah berakhir atau dilepas.', content: true },
};

interface Permit {
  rights: Rights;
  allowTranslation: boolean;
  language: string;
}

export const canUseContent = ({ rights }: Pick<Permit, 'rights'>): boolean => RIGHTS[rights].content;
export const canTranslate = (work: Permit): boolean =>
  canUseContent(work) && work.allowTranslation && work.language !== 'id';

export const NO_CONTENT = 'Izin isi karya ini belum dicatat, jadi teksnya tidak diambil.';
export const NO_TRANSLATION = 'Izin menerjemahkan karya ini belum dicatat.';
