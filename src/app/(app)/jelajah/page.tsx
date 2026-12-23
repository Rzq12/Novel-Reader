import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBox } from '@/components/forms/filter-box';
import { PageBody } from '@/components/shell/app-shell';
import { Empty, PageHeader, SectionTitle } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { chapterCount, CoverGrid, SaveButton, SmallCard } from '@/components/work/cards';
import { requireSession } from '@/lib/auth/guard';
import { explore, usedGenres } from '@/lib/catalog';
import { getDb } from '@/lib/db/client';
import { ago, authorLabel, count, genreLabel, KIND, month, shortDate, workHref } from '@/lib/labels';

export const metadata: Metadata = { title: 'Jelajah' };

const KINDS = [
  ['', 'Semua jenis'],
  ['novel', 'Novel'],
  ['komik', 'Komik'],
] as const;

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ jenis?: string }> }) {
  const user = await requireSession();
  const { jenis } = await searchParams;
  const kind = jenis === 'novel' || jenis === 'komik' ? jenis : undefined;
  const db = getDb();
  const { spotlight, popular, recommended, updated, added } = explore(db, user, kind);
  const genres = usedGenres(db, user).slice(0, 12);
  const now = Date.now();
  return (
    <PageBody>
      <PageHeader eyebrow="Katalog novel dan komik" title="Jelajahi Karya">
        <FilterBox action="/cari" value="" label="Cari judul atau penulis" className="md:w-80" />
      </PageHeader>

      <nav aria-label="Jenis dan genre" className="flex flex-wrap items-center gap-2">
        {KINDS.map(([value, label]) => (
          <Link key={value} href={value ? `/jelajah?jenis=${value}` : '/jelajah'} aria-current={(kind ?? '') === value ? 'true' : undefined} className="chip">
            {label}
          </Link>
        ))}
        {genres.map(({ slug, name }) => (
          <Link key={slug} href={`/cari?genre=${slug}${kind ? `&jenis=${kind}` : ''}`} className="chip">
            {name}
          </Link>
        ))}
      </nav>

      {!spotlight ? (
        <Empty icon="explore" title="Belum ada karya di sini">
          {user.role === 'admin' ? 'Tambahkan atau terbitkan karya lewat menu Kelola.' : 'Karya baru akan muncul setelah diterbitkan.'}
        </Empty>
      ) : (
        <>
          <section aria-labelledby="sorotan" className="flex flex-col gap-4">
            <h2 id="sorotan" className="font-display text-headline-md">
              Sorotan
            </h2>
            <article data-hue={spotlight.hue} className="grid grid-cols-1 items-center gap-8 rounded-sm border border-line bg-elevated p-6 md:grid-cols-12 lg:p-8">
              <Link href={workHref(spotlight)} className="mx-auto w-full max-w-[220px] md:col-span-4 lg:col-span-3">
                <Cover hue={spotlight.hue} cover={spotlight.cover} alt={`Sampul ${spotlight.title}`} sizes="220px" eager />
              </Link>
              <div className="flex min-w-0 flex-col gap-4 md:col-span-8 lg:col-span-9">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="text-label uppercase text-hue">
                    {KIND[spotlight.kind]} · {spotlight.genres[0] ?? 'Pilihan'}
                  </span>
                  <span className="text-body-sm tabular-nums text-muted">{chapterCount(spotlight)}</span>
                </div>
                <h3 className="text-balance break-words font-display text-display-sm lg:text-display-lg">{spotlight.title}</h3>
                <p className="text-title text-muted">Oleh {authorLabel(spotlight)}</p>
                {spotlight.synopsis && <p className="line-clamp-4 max-w-[680px] text-pretty font-read text-reading-sm">{spotlight.synopsis}</p>}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link href={workHref(spotlight)} className="btn">
                    Buka karya
                  </Link>
                  <SaveButton work={spotlight} />
                </div>
              </div>
            </article>
          </section>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <section aria-labelledby="populer" className="flex flex-col gap-4 lg:col-span-7">
              <SectionTitle id="populer" title="Paling Banyak Dibaca">
                <Link href="/cari?urut=populer" className="link">
                  Lihat semua
                </Link>
              </SectionTitle>
              {popular.length > 0 ? (
                <ol className="divide-y divide-line">
                  {popular.map((work, i) => (
                    <li key={work.id} data-hue={work.hue}>
                      <Link href={workHref(work)} className="group flex items-start gap-4 py-4">
                        <span className="w-8 shrink-0 font-display text-headline-lg tabular-nums text-muted">{String(i + 1).padStart(2, '0')}</span>
                        <div className="w-16 shrink-0">
                          <Cover hue={work.hue} cover={work.cover} alt="" sizes="64px" />
                        </div>
                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="text-label-sm uppercase text-hue">{genreLabel(work)}</span>
                          <h3 className="break-words text-title-lg group-hover:text-hue">{work.title}</h3>
                          <p className="text-body-sm text-muted">
                            {authorLabel(work)} · {chapterCount(work)}
                          </p>
                          <p className="text-body-sm tabular-nums text-muted">{count(work.readers)} pembaca</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="py-4 text-muted">Belum ada yang dibaca.</p>
              )}
            </section>
            <section aria-labelledby="rekomendasi" className="flex flex-col gap-4 lg:col-span-5">
              <SectionTitle id="rekomendasi" title="Untuk Kamu">
                <span className="text-body-sm text-muted">Dari genre di pustakamu</span>
              </SectionTitle>
              {recommended.length > 0 ? (
                <div className="flex flex-col gap-4">
                  {recommended.map((work) => (
                    <SmallCard key={work.id} work={work} wide>
                      <p className="line-clamp-3 text-pretty text-body-sm text-muted">
                        {authorLabel(work)}
                        {work.synopsis && ` · ${work.synopsis}`}
                      </p>
                    </SmallCard>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-muted">Semua karya yang ada sudah masuk pustakamu.</p>
              )}
            </section>
          </div>

          {updated.length > 0 && (
            <section aria-labelledby="diperbarui" className="flex flex-col gap-4">
              <SectionTitle id="diperbarui" title="Baru Diperbarui">
                <Link href="/cari?urut=diperbarui" className="link">
                  Lihat semua
                </Link>
              </SectionTitle>
              <CoverGrid works={updated} note={(work) => `${count(work.total)} bab`} />
            </section>
          )}

          <section aria-labelledby="ditambahkan" className="flex flex-col gap-4">
            <SectionTitle id="ditambahkan" title="Baru Ditambahkan">
              <span className="text-body-sm tabular-nums text-muted">{month(now)}</span>
            </SectionTitle>
            <CoverGrid works={added} note={(work) => (now - work.addedAt < 7 * 86_400_000 ? ago(work.addedAt, now) : shortDate(work.addedAt))} />
          </section>
        </>
      )}
    </PageBody>
  );
}
