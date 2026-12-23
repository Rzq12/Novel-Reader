import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AutoRefresh } from '@/components/auto-refresh';
import { PageBody } from '@/components/shell/app-shell';
import { Pager, Panel } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { Icon } from '@/components/ui/icon';
import { ReadLink } from '@/components/work/cards';
import { ChapterRowLarge } from '@/components/work/chapter-row';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { authorLabel, chaptersHref, count, workHref } from '@/lib/labels';
import { lastPlace } from '@/lib/library';
import { getNovelPage, listChapters } from '@/lib/novels';

interface Props {
  params: Promise<{ jenis: string; id: string }>;
  searchParams: Promise<{ hal?: string; urut?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await requireSession();
  const work = getNovelPage(getDb(), user, Number((await params).id));
  return { title: work ? `Daftar isi ${work.title}` : 'Karya tidak ditemukan' };
}

export default async function ChapterListPage({ params, searchParams }: Props) {
  const user = await requireSession();
  const { jenis, id } = await params;
  const { hal, urut } = await searchParams;
  const db = getDb();
  const work = jenis === 'novel' || jenis === 'komik' ? getNovelPage(db, user, Number(id)) : null;
  if (!work) notFound();
  if (work.kind !== jenis) redirect(chaptersHref(work));
  const newest = urut === 'terbaru';
  const { page, pages, chapters } = listChapters(db, user, work, { wanted: Number(hal) > 0 ? Math.floor(Number(hal)) : undefined, newest });
  const { minutesLeft } = lastPlace(db, user, work.id);
  const read = chapters.filter((c) => c.reading === 'selesai').length;
  const pager = (
    <Pager
      page={page}
      pages={pages}
      label="Halaman daftar bab"
      href={(n) => `${chaptersHref(work)}?${new URLSearchParams({ hal: String(n), ...(newest && { urut: 'terbaru' }) })}`}
    />
  );
  return (
    <PageBody width="sempit" hue={work.hue}>
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <Link href={workHref(work)} className="tap inline-flex items-center gap-1 text-label-lg text-muted hover:text-ink">
          <Icon name="arrow_back" />
          Kembali ke karya
        </Link>
        <span className="text-label uppercase tabular-nums text-hue">
          {count(work.total)} bab{work.started && pages === 1 && ` · ${read} selesai`}
        </span>
      </div>
      <header className="flex flex-col justify-between gap-6 border-b border-outline pb-6 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <div className="w-16 shrink-0">
            <Cover hue={work.hue} cover={work.cover} alt="" sizes="64px" eager />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-label uppercase text-hue">Daftar isi</span>
            <h1 className="text-balance break-words font-display text-display-sm lg:text-display-lg">{work.title}</h1>
            <p className="text-body text-muted">{authorLabel(work)}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link href={`${chaptersHref(work)}?hal=1${newest ? '' : '&urut=terbaru'}`} className="chip">
            {newest ? 'Terbaru dulu' : 'Terlama dulu'}
          </Link>
          <ReadLink work={work} />
        </div>
      </header>
      {!work.readable && <Panel>Isi bab belum punya izin untuk ditampilkan di sini. Tiap bab berisi tautan ke sumbernya.</Panel>}
      {chapters.length > 0 ? (
        <section aria-label="Bab" className="flex flex-col gap-6">
          {pager}
          <ol className="divide-y divide-line border-y border-line">
            {chapters.map((chapter) => (
              <ChapterRowLarge key={chapter.id} work={work} chapter={chapter} minutesLeft={minutesLeft} />
            ))}
          </ol>
          {pager}
        </section>
      ) : (
        <p className="text-muted">Belum ada bab.</p>
      )}
      {user.role === 'admin' && chapters.some((c) => c.state === 'antre') && <AutoRefresh />}
    </PageBody>
  );
}
