import Link from 'next/link';
import { LANGUAGES } from '@/lib/labels';
import type { ChapterPage, ReadingStatus } from '@/lib/reading-page';
import { Panel } from '../ui/bits';
import { Icon } from '../ui/icon';

interface Props {
  page: ChapterPage;
  status: ReadingStatus;
  offline: boolean;
  /** Terjemahan sudah ada, tetapi pembaca masih melihat teks aslinya. */
  unseen: boolean;
  onRetry: () => void;
}

/** Keterangan di bawah judul bab: apa yang sedang terjadi dan apa yang bisa dilakukan. */
export function ChapterStatus({ page, status, offline, unseen, onRetry }: Props) {
  const { state, hasSource, deferredUntil, error, notice } = status;
  const original = LANGUAGES[page.language] ?? 'asli';
  if (state === 'diterjemahkan') {
    // Panel tetap ada sampai terjemahan ditampilkan, supaya teks yang sedang dibaca tidak meloncat.
    return unseen ? <Panel>Terjemahan sudah siap. Teks di bawah ini masih bahasa {original}.</Panel> : null;
  }
  if (state === 'asli') return null;
  if (state === 'terkunci') return <Locked page={page} />;
  const failed = state === 'gagal';
  const text = offline
    ? 'Server tidak menjawab. Periksa koneksi internet, halaman ini akan mencoba lagi.'
    : failed
      ? `${hasSource ? 'Belum diterjemahkan.' : 'Bab belum bisa diambil.'} ${error ?? ''}`
      : deferredUntil !== null
        ? 'Batas harian tercapai. Terjemahan lanjut pukul 00.00 WIB.'
        : (notice?.text ??
          (hasSource ? `Sedang diterjemahkan. Sementara ini teks ${original}nya.` : 'Mengambil bab dari HangulPlanet.'));
  return (
    <Panel
      action={
        failed ? (
          <button type="button" onClick={onRetry} className="link">
            {hasSource ? 'Coba terjemahkan lagi' : 'Coba ambil lagi'}
          </button>
        ) : !offline && notice?.action ? (
          <Link href={notice.action === 'settings' ? '/admin/ai' : '/admin'} className="link">
            {notice.action === 'settings' ? 'Buka pengaturan AI' : 'Buka Kelola'}
          </Link>
        ) : null
      }
    >
      {text}
    </Panel>
  );
}

function Locked({ page: { sourceUrl, kind } }: { page: ChapterPage }) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-sm border border-line bg-elevated p-6 font-ui text-body">
      <Icon name="lock" size={24} className="text-muted" />
      <h2 className="font-display text-headline-md">Isi bab tidak tersedia di sini</h2>
      <p className="text-muted">
        {kind === 'komik' ? 'Halaman komiknya' : 'Teksnya'} belum punya izin untuk disimpan atau diterjemahkan di sini.
        {sourceUrl ? ' Bab ini bisa dibaca di situs aslinya.' : ''}
      </p>
      {sourceUrl && (
        <a href={sourceUrl} target="_blank" rel="noreferrer noopener" className="btn gap-2">
          <Icon name="open_in_new" />
          Baca di situs aslinya
        </a>
      )}
    </section>
  );
}
