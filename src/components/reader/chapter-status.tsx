import Link from 'next/link';
import type { ReadingStatus } from '@/lib/reading-page';

/** Keterangan di bawah judul bab: apa yang sedang terjadi dan apa yang bisa dilakukan. */
export function ChapterStatus({ status, offline, onRetry }: { status: ReadingStatus; offline: boolean; onRetry: () => void }) {
  const { state, hasSource, deferredUntil, error, notice } = status;
  if (state === 'diterjemahkan') return null;
  const failed = state === 'gagal';
  const text = offline
    ? 'Server tidak menjawab. Periksa koneksi internet, halaman ini akan mencoba lagi.'
    : failed
      ? `${hasSource ? 'Belum diterjemahkan.' : 'Bab belum bisa diambil.'} ${error ?? ''}`
      : deferredUntil !== null
        ? 'Batas harian tercapai. Terjemahan lanjut pukul 00.00 WIB.'
        : (notice?.text ??
          (hasSource ? 'Sedang diterjemahkan. Sementara ini teks Inggrisnya.' : 'Mengambil bab dari HangulPlanet.'));
  return (
    <div role="status" className="mt-6 flex flex-wrap items-center justify-between gap-x-4 bg-surface px-4 py-1">
      <p className="py-2">{text}</p>
      {failed && (
        <button type="button" onClick={onRetry} className="link">
          {hasSource ? 'Coba terjemahkan lagi' : 'Coba ambil lagi'}
        </button>
      )}
      {!failed && !offline && notice?.action && (
        <Link href={notice.action === 'settings' ? '/pengaturan' : '/'} className="link">
          {notice.action === 'settings' ? 'Buka pengaturan' : 'Buka rak buku'}
        </Link>
      )}
    </div>
  );
}
