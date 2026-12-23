import type { WorkCard } from './catalog';
import type { Kind, WorkStatus } from './db/schema';

export const STATUS: Record<WorkStatus, string> = { berjalan: 'Berjalan', tamat: 'Tamat', hiatus: 'Hiatus', dihentikan: 'Dihentikan' };
export const KIND: Record<Kind, string> = { novel: 'Novel', komik: 'Komik' };

/** Bahasa karya yang dikenal, dengan kode ISO sebagai kuncinya. */
export const LANGUAGES: Record<string, string> = {
  id: 'Indonesia',
  en: 'Inggris',
  ko: 'Korea',
  ja: 'Jepang',
  zh: 'Mandarin',
};

type Linked = { id: number; kind: Kind };
export const workHref = ({ kind, id }: Linked): string => `/${kind}/${id}`;
export const chaptersHref = (work: Linked): string => `${workHref(work)}/bab`;
export const chapterHref = (work: Linked, number: number): string => `${workHref(work)}/bab/${number}`;

const nf = new Intl.NumberFormat('id-ID');
export const count = (n: number): string => nf.format(n);

const DATE = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
const SHORT = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' });
const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
const CLOCK = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
export const date = (at: number): string => DATE.format(at);
export const shortDate = (at: number): string => SHORT.format(at);
export const month = (at: number): string => MONTH.format(at);
export const clock = (at: number): string => CLOCK.format(at);

export function ago(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} jam lalu`;
  if (minutes < 2880) return 'kemarin';
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)} hari lalu`;
  return new Date(at).getFullYear() === new Date(now).getFullYear() ? shortDate(at) : date(at);
}

export const duration = (minutes: number): string =>
  minutes < 60 ? `${minutes} mnt` : `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`;

/** Genre pertama, atau jenis karyanya kalau genre belum diisi. */
export const genreLabel = (work: Pick<WorkCard, 'genres' | 'kind'>): string => work.genres[0] ?? KIND[work.kind];
export const authorLabel = (work: Pick<WorkCard, 'authors'>): string => work.authors.join(', ') || 'Penulis belum tercatat';

export function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }).format(now));
  return hour < 4 ? 'Selamat malam' : hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
}
