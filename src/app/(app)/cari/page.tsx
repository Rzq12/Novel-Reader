import type { Metadata } from 'next';
import Link from 'next/link';
import { PageBody } from '@/components/shell/app-shell';
import { Empty, Pager } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { Icon } from '@/components/ui/icon';
import { chapterCount } from '@/components/work/cards';
import { requireSession } from '@/lib/auth/guard';
import { searchWorks, usedGenres, type Sort } from '@/lib/catalog';
import { getDb } from '@/lib/db/client';
import type { Kind, WorkStatus } from '@/lib/db/schema';
import { authorLabel, chapterHref, count, genreLabel, KIND, STATUS, workHref } from '@/lib/labels';

export const metadata: Metadata = { title: 'Cari' };

const SORTS: Record<Sort, string> = {
  relevan: 'Paling cocok',
  populer: 'Paling banyak dibaca',
  diperbarui: 'Baru diperbarui',
  baru: 'Baru ditambahkan',
  judul: 'Judul A sampai Z',
};
type Params = { q?: string; jenis?: string; status?: string; genre?: string; tag?: string; urut?: string; pustaka?: string; hal?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireSession();
  const params = await searchParams;
  const db = getDb();
  const kind = params.jenis === 'novel' || params.jenis === 'komik' ? (params.jenis as Kind) : undefined;
  const status = params.status && params.status in STATUS ? (params.status as WorkStatus) : undefined;
  const sort = params.urut && params.urut in SORTS ? (params.urut as Sort) : 'relevan';
  const library = params.pustaka === '1';
  const q = (params.q ?? '').trim().slice(0, 100);
  const { items, total, page, pages } = searchWorks(db, user, {
    q,
    kind,
    status,
    genre: params.genre,
    tag: params.tag,
    library,
    sort,
    page: Number(params.hal) || 1,
  });
  const genres = usedGenres(db, user);
  const current: Record<string, string> = Object.fromEntries(
    Object.entries({ q, jenis: kind, status, genre: params.genre, tag: params.tag, urut: sort === 'relevan' ? '' : sort, pustaka: library ? '1' : '' }).filter(
      (e): e is [string, string] => Boolean(e[1]),
    ),
  );
  const link = (patch: Record<string, string | undefined>) => {
    const next = Object.fromEntries(Object.entries({ ...current, ...patch }).filter((e): e is [string, string] => Boolean(e[1])));
    return `/cari?${new URLSearchParams(next)}`;
  };
  const filtered = Object.keys(current).some((key) => key !== 'q');
  const chip = (label: string, active: boolean, patch: Record<string, string | undefined>) => (
    <Link key={label} href={link(patch)} scroll={false} aria-current={active ? 'true' : undefined} className="chip px-2">
      {label}
    </Link>
  );

  return (
    <PageBody width="sedang">
      <section className="flex flex-col gap-4 border-b border-line pb-6">
        <h1 className="sr-only">Cari karya</h1>
        <form action="/cari" role="search" className="flex flex-col gap-4">
          {Object.entries(current)
            .filter(([key]) => key !== 'q' && key !== 'genre' && key !== 'urut')
            .map(([key, value]) => (
              <input key={key} type="hidden" name={key} value={value} />
            ))}
          <label htmlFor="cari" className="eyebrow">
            Cari di katalog dan pustaka
          </label>
          <div className="relative flex items-center">
            <Icon name="search" size={22} className="pointer-events-none absolute left-4 text-muted" />
            <input
              id="cari"
              name="q"
              type="search"
              defaultValue={q}
              autoFocus={!q && !filtered}
              maxLength={100}
              autoComplete="off"
              placeholder="Judul, judul asli, penulis, atau isi sinopsis"
              className="field py-4 pl-12 pr-24 text-title-lg"
            />
            <button type="submit" className="btn absolute right-2 px-4">
              Cari
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-label sm:flex-none">
              Genre
              <select name="genre" defaultValue={params.genre ?? ''} className="field">
                <option value="">Semua genre</option>
                {genres.map(({ slug, name, count: n }) => (
                  <option key={slug} value={slug}>
                    {name} ({n})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-label sm:flex-none">
              Urutkan
              <select name="urut" defaultValue={sort} className="field">
                {Object.entries(SORTS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn-alt py-[9px]">
              Terapkan
            </button>
          </div>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <p role="status" className="text-body text-muted">
            <strong className="font-semibold tabular-nums text-ink">{count(total)} karya</strong>
            {q && (
              <>
                {' '}
                untuk <strong className="font-semibold text-ink">“{q}”</strong>
              </>
            )}
          </p>
          <nav aria-label="Penyaring" className="flex flex-wrap items-center gap-2">
            {chip('Semua status', !status, { status: undefined })}
            {chip('Tamat', status === 'tamat', { status: status === 'tamat' ? undefined : 'tamat' })}
            {chip('Berjalan', status === 'berjalan', { status: status === 'berjalan' ? undefined : 'berjalan' })}
            {(['novel', 'komik'] as const).map((k) => chip(KIND[k], kind === k, { jenis: kind === k ? undefined : k }))}
            {chip('Di pustaka saya', library, { pustaka: library ? undefined : '1' })}
          </nav>
        </div>
      </section>

      {items.length > 0 ? (
        <section aria-label="Hasil pencarian" className="-mt-8 flex flex-col gap-6 lg:-mt-12">
          <ul className="divide-y divide-line">
            {items.map((work) => (
              <li key={work.id} data-hue={work.hue} className="flex flex-col items-start gap-4 py-6 sm:flex-row sm:gap-6">
                <div className="flex w-full min-w-0 flex-1 gap-4 sm:gap-6">
                  <Link href={workHref(work)} tabIndex={-1} aria-hidden="true" className="w-24 shrink-0">
                    <Cover hue={work.hue} cover={work.cover} alt="" sizes="96px" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-4">
                      <span className="text-label uppercase text-hue">{genreLabel(work)}</span>
                      <span className="text-body-sm tabular-nums text-muted">
                        {KIND[work.kind]} · {chapterCount(work)}
                      </span>
                    </div>
                    <h2 className="break-words font-display text-headline-md">
                      <Link href={workHref(work)} className="hover:text-hue">
                        {work.title}
                      </Link>
                    </h2>
                    <p className="text-body text-muted">{authorLabel(work)}</p>
                    {work.synopsis && <p className="line-clamp-3 max-w-[680px] text-pretty pt-1 font-read text-reading-sm">{work.synopsis}</p>}
                  </div>
                </div>
                {work.started ? (
                  <Link href={chapterHref(work, work.current!.number)} className="btn shrink-0 px-4">
                    Lanjut Bab {work.current!.number}
                  </Link>
                ) : (
                  <Link href={workHref(work)} className="btn-alt shrink-0 px-4">
                    Buka karya
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <Pager page={page} pages={pages} label="Halaman hasil" href={(n) => link({ hal: String(n) })} />
        </section>
      ) : (
        <Empty
          icon="menu_book"
          title="Tidak ada karya yang cocok"
          action={
            <Link href="/cari" className="btn">
              Tampilkan semua karya
            </Link>
          }
        >
          Coba nama penulis, kata yang lebih pendek, atau lepas penyaringnya.
        </Empty>
      )}
    </PageBody>
  );
}
