import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { updateChapterList } from '@/app/actions';
import { AppHeader } from '@/components/app-header';
import { AutoRefresh } from '@/components/auto-refresh';
import { ChapterNumber } from '@/components/chapter-number';
import { Notices } from '@/components/notices';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import type { ChapterState } from '@/lib/jobs/reading';
import { CHAPTERS_PER_PAGE, getNovelPage } from '@/lib/novels';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ hal?: string }>;
}

const STATES: Record<ChapterState, string> = {
  belum_diambil: 'Belum diambil',
  antre: 'Antre',
  diterjemahkan: 'Diterjemahkan',
  gagal: 'Gagal',
};

async function load({ params, searchParams }: Props) {
  await requireSession();
  const wanted = Number((await searchParams).hal);
  return getNovelPage(getDb(), Number((await params).id), wanted > 0 ? Math.floor(wanted) : undefined);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props))?.title ?? 'Novel tidak ditemukan' };
}

export default async function NovelDetailPage(props: Props) {
  await requireSession();
  const novel = await load(props);
  if (!novel) notFound();
  const { current } = novel;
  const busy = novel.loading || novel.chapters.some((c) => c.state === 'antre');
  return (
    <div data-hue={novel.hue}>
      <AppHeader current={null} />
      <main className="pb-16 pt-4">
        <Notices />
        <section className="mx-auto max-w-3xl px-4 pt-4">
          <h1 className="max-w-xl text-balance font-display text-5xl font-extrabold leading-[0.95]">{novel.title}</h1>
          {novel.synopsis && <p className="mt-4 max-w-prose font-read text-lg leading-relaxed">{novel.synopsis}</p>}
          {current && (
            <div className="mt-8 flex items-end gap-6">
              <ChapterNumber value={current.number} size="hero" />
              <Link href={`/novel/${novel.id}/bab/${current.number}`} className="btn">
                {novel.started ? 'Lanjut' : 'Mulai'} bab {current.number}
              </Link>
            </div>
          )}
        </section>

        <section aria-labelledby="daftar-bab" className="mx-auto mt-16 max-w-3xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="daftar-bab" className="font-display text-3xl font-bold">
              {novel.total > 0 ? `${novel.total} bab` : 'Daftar bab'}
            </h2>
            <form action={updateChapterList}>
              <input type="hidden" name="id" value={novel.id} />
              <button type="submit" disabled={novel.loading} className="link">
                Perbarui daftar bab
              </button>
            </form>
          </div>
          {novel.loading && (
            <p role="status" className="py-2">
              Mengambil daftar bab. Novel panjang bisa butuh beberapa menit.
            </p>
          )}
          {!novel.loading && novel.notice && <p className="py-2">{novel.notice}</p>}

          <ol className="mt-2">
            {novel.chapters.map((chapter) => (
              <li key={chapter.number}>
                <Link
                  href={`/novel/${novel.id}/bab/${chapter.number}`}
                  prefetch={false}
                  aria-current={novel.started && chapter.number === current?.number ? 'true' : undefined}
                  className="flex min-h-12 items-baseline gap-4 border-t border-surface py-2 hover:bg-surface aria-[current]:bg-surface aria-[current]:font-semibold"
                >
                  <span className="w-12 shrink-0 text-right font-display text-2xl font-bold tabular-nums text-hue">
                    {chapter.number}
                  </span>
                  <span className="min-w-0 flex-1">{chapter.title}</span>
                  <span className="shrink-0 pr-2 text-sm text-muted">{STATES[chapter.state]}</span>
                </Link>
              </li>
            ))}
          </ol>

          {novel.pages > 1 && (
            <nav aria-label="Halaman daftar bab" className="mt-6 flex flex-wrap gap-x-4">
              {Array.from({ length: novel.pages }, (_, i) => i + 1).map((page) => (
                <Link
                  key={page}
                  href={`/novel/${novel.id}?hal=${page}#daftar-bab`}
                  aria-current={page === novel.page ? 'page' : undefined}
                  className="link aria-[current]:font-bold aria-[current]:no-underline"
                >
                  {(page - 1) * CHAPTERS_PER_PAGE + 1} sampai {Math.min(page * CHAPTERS_PER_PAGE, novel.total)}
                </Link>
              ))}
            </nav>
          )}
        </section>
        {busy && <AutoRefresh />}
      </main>
    </div>
  );
}
