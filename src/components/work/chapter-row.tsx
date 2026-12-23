import Link from 'next/link';
import type { ChapterState } from '@/lib/jobs/reading';
import { chapterHref, shortDate } from '@/lib/labels';
import type { ChapterRow, NovelPage } from '@/lib/novels';
import { Icon } from '../ui/icon';

export const STATES: Record<ChapterState, string> = {
  belum_diambil: 'Belum diambil',
  antre: 'Antre',
  diterjemahkan: 'Diterjemahkan',
  gagal: 'Gagal',
  asli: 'Teks asli',
  terkunci: 'Tautan saja',
};
/** Keterangan pengolahan hanya berguna kalau babnya belum siap dibaca. */
const WORTH_SHOWING: ChapterState[] = ['belum_diambil', 'antre', 'gagal', 'terkunci'];

interface Props {
  work: Pick<NovelPage, 'id' | 'kind'>;
  chapter: ChapterRow;
  minutesLeft: number | null;
}

function describe({ chapter, minutesLeft }: Props): string {
  const { reading, minutes, pages, state, draft, review, readAt } = chapter;
  const size = pages > 0 ? `${pages} halaman` : minutes !== null ? `${minutes} mnt baca` : null;
  const parts =
    reading === 'sekarang'
      ? ['Sedang dibaca', minutesLeft !== null && pages === 0 ? `sisa ${minutesLeft} mnt` : size]
      : reading === 'selesai'
        ? ['Selesai', readAt !== null && shortDate(readAt)]
        : ['Belum dibaca', size];
  return [...parts, WORTH_SHOWING.includes(state) && STATES[state], draft && 'Draf', review && 'Perlu ditinjau'].filter(Boolean).join(' · ');
}

/** Baris bab ringkas di halaman karya. */
export function ChapterRowSmall(props: Props) {
  const { work, chapter } = props;
  const current = chapter.reading === 'sekarang';
  return (
    <li>
      <Link
        href={chapterHref(work, chapter.number)}
        prefetch={false}
        aria-current={current ? 'true' : undefined}
        className={`flex items-center justify-between gap-4 px-2 py-4 transition-colors duration-[120ms] hover:bg-surface ${current ? 'bg-soft/50' : ''}`}
      >
        <div className="flex min-w-0 items-baseline gap-6">
          <span className={`w-10 shrink-0 font-display text-headline-md tabular-nums ${current ? 'text-hue' : 'text-muted'}`}>{chapter.number}</span>
          <div className="flex min-w-0 flex-col">
            <span className={`break-words text-title ${chapter.reading === 'selesai' ? 'text-muted' : 'text-ink'}`}>{chapter.title}</span>
            <span className={`text-body-sm tabular-nums ${current ? 'font-semibold text-hue' : 'text-muted'}`}>{describe(props)}</span>
          </div>
        </div>
        {current ? (
          <Icon name="arrow_forward" size={20} className="text-hue" />
        ) : chapter.reading === 'selesai' ? (
          <Icon name="check" className="text-hue" />
        ) : (
          chapter.publishedAt && <span className="shrink-0 text-label tabular-nums text-muted">{shortDate(chapter.publishedAt)}</span>
        )}
      </Link>
    </li>
  );
}

/** Baris bab besar di daftar isi. */
export function ChapterRowLarge(props: Props) {
  const { work, chapter } = props;
  const current = chapter.reading === 'sekarang';
  const tone = current ? 'text-hue' : chapter.reading === 'selesai' ? 'text-muted' : 'text-ink';
  return (
    <li>
      <Link
        href={chapterHref(work, chapter.number)}
        prefetch={false}
        aria-current={current ? 'true' : undefined}
        className={`flex items-center justify-between gap-6 px-4 py-6 transition-colors duration-[120ms] ${current ? 'border-l-2 border-hue bg-soft/60 hover:bg-soft' : 'hover:bg-surface'}`}
      >
        <div className="flex min-w-0 items-baseline gap-4 sm:gap-8">
          <span className={`min-w-12 shrink-0 font-display text-headline-sm tabular-nums lg:text-headline-lg ${tone}`}>{chapter.number}</span>
          <div className="flex min-w-0 flex-col gap-1">
            <span className={`break-words text-title-lg ${current ? 'text-ink' : tone}`}>{chapter.title}</span>
            <span className={`text-body-sm tabular-nums ${current ? 'font-semibold text-hue' : 'text-muted'}`}>{describe(props)}</span>
          </div>
        </div>
        {current ? (
          <span className="shrink-0 rounded-sm bg-hue px-4 py-1 text-label text-on-hue">Dibaca</span>
        ) : chapter.reading === 'selesai' ? (
          <Icon name="check" className="text-hue" />
        ) : (
          chapter.publishedAt && <span className="shrink-0 text-label tabular-nums text-muted">{shortDate(chapter.publishedAt)}</span>
        )}
      </Link>
    </li>
  );
}
