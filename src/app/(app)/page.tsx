import type { Metadata } from 'next';
import Link from 'next/link';
import { AutoRefresh } from '@/components/auto-refresh';
import { FilterBox } from '@/components/forms/filter-box';
import { Notices } from '@/components/notices';
import { PageBody } from '@/components/shell/app-shell';
import { Empty, PageHeader, Progress, SectionTitle } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { Icon } from '@/components/ui/icon';
import { CoverGrid, SmallCard } from '@/components/work/cards';
import { requireSession } from '@/lib/auth/guard';
import { listLibrary, type WorkCard } from '@/lib/catalog';
import { getDb } from '@/lib/db/client';
import { ago, authorLabel, chapterHref, count, duration, genreLabel, greeting, KIND, STATUS, workHref } from '@/lib/labels';
import { lastPlace, readingStats, type Place } from '@/lib/library';

export const metadata: Metadata = { title: 'Pustaka' };

const TABS: [string, string, (work: WorkCard) => boolean][] = [
  ['semua', 'Semua', () => true],
  ['dibaca', 'Dibaca', (w) => w.started && !w.completed],
  ['selesai', 'Selesai', (w) => w.completed],
  ['disimpan', 'Disimpan', (w) => w.saved],
  ['novel', 'Novel', (w) => w.kind === 'novel'],
  ['komik', 'Komik', (w) => w.kind === 'komik'],
];

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string }> }) {
  const user = await requireSession();
  const { q = '', tab = 'semua' } = await searchParams;
  const db = getDb();
  const now = new Date();
  const library = listLibrary(db, user);
  const active = library.filter((w) => w.started && !w.completed);
  const [lead = library.find((w) => w.current && !w.started), second] = active;
  const recent = library.filter((w) => w.started && w !== lead && w !== second).slice(0, 3);
  const stats = readingStats(db, user.id, now);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (w: WorkCard) => words.every((word) => `${w.title} ${w.authors.join(' ')}`.toLowerCase().includes(word));
  const chosen = TABS.find(([id]) => id === tab) ?? TABS[0]!;
  const found = library.filter((w) => matches(w) && chosen[2](w));
  const admin = user.role === 'admin';

  return (
    <PageBody>
      <PageHeader eyebrow="Pustaka pribadi" title={`${greeting(now)}, ${user.displayName}`} open>
        {library.length > 0 && (
          <FilterBox action="/" value={q} label="Saring pustaka" live keep={tab === 'semua' ? {} : { tab }} className={q ? 'md:w-72' : 'max-md:hidden md:w-72'} />
        )}
      </PageHeader>
      {admin && <Notices />}

      {library.length === 0 && (
        <Empty
          icon="local_library"
          title="Pustaka masih kosong"
          action={
            <>
              <Link href="/jelajah" className="btn">
                Jelajahi karya
              </Link>
              {admin && (
                <Link href="/admin/impor" className="btn-alt">
                  Impor karya
                </Link>
              )}
            </>
          }
        >
          Simpan karya dari Jelajah, atau mulai membaca. Karya yang dibaca otomatis masuk ke sini.
        </Empty>
      )}

      {lead && !q && (
        <section aria-labelledby="lanjut" className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="lanjut" className="font-display text-headline-sm lg:text-headline-lg">
              {active.length > 0 ? 'Lanjutkan Membaca' : 'Mulai Membaca'}
            </h2>
            {active.length > 0 && <span className="text-body-sm tabular-nums text-muted max-sm:hidden">{active.length} karya sedang dibaca</span>}
          </div>
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <LeadCard work={lead} place={lastPlace(db, user, lead.id)} now={now.getTime()} />
            <div className="flex flex-col gap-6 max-sm:hidden lg:col-span-4">
              {second && <SecondCard work={second} />}
              <div className="flex items-center justify-between gap-4 rounded-sm border border-line bg-surface p-6">
                <div className="flex flex-col gap-1">
                  <span className="eyebrow">Tujuh hari ini</span>
                  <span className="font-display text-headline-md tabular-nums">{duration(stats.weekMinutes)}</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-body-sm tabular-nums text-muted">{count(stats.weekChapters)} bab</span>
                  <Link href="/riwayat" className="link">
                    Lihat riwayat
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {recent.length > 0 && !q && (
        <section aria-labelledby="terakhir" className="flex flex-col gap-4 max-sm:order-last">
          <SectionTitle id="terakhir" title="Terakhir Dibaca">
            <Link href="/riwayat" className="link">
              Semua riwayat
            </Link>
          </SectionTitle>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
            {recent.map((work) => (
              <SmallCard key={work.id} work={work}>
                <span className="text-body-sm tabular-nums text-muted">
                  {work.completed ? 'Selesai' : `Bab ${work.current!.number} · ${work.percent}%`} · {ago(work.readAt!, now.getTime())}
                </span>
              </SmallCard>
            ))}
          </div>
        </section>
      )}

      {library.length > 0 && (
        <section aria-labelledby="pustaka" className="flex flex-col gap-4">
          <SectionTitle id="pustaka" title="Pustaka Saya">
            <nav aria-label="Saring pustaka" className="flex max-w-full items-center gap-x-6 overflow-x-auto max-sm:-mb-2">
              {TABS.map(([id, label, test]) => (
                <Link
                  key={id}
                  href={`/?${new URLSearchParams({ ...(q && { q }), ...(id !== 'semua' && { tab: id }) })}`}
                  scroll={false}
                  aria-current={id === chosen[0] ? 'true' : undefined}
                  className="tap inline-flex shrink-0 items-center border-b-2 border-transparent pb-1 text-label tabular-nums text-muted hover:text-ink aria-[current]:border-primary aria-[current]:text-ink"
                >
                  {label} ({library.filter((w) => matches(w) && test(w)).length})
                </Link>
              ))}
            </nav>
          </SectionTitle>
          {found.length > 0 ? (
            <CoverGrid works={found} progress />
          ) : (
            <p role="status" className="py-6 text-muted">
              {q ? `Tidak ada karya di pustaka yang cocok dengan “${q}”.` : 'Belum ada karya di bagian ini.'}
            </p>
          )}
        </section>
      )}
      {library.some((w) => w.loading) && <AutoRefresh />}
    </PageBody>
  );
}

function LeadCard({ work, place, now }: { work: WorkCard; place: Place; now: number }) {
  const current = work.current!;
  const meta = [
    place.minutesLeft !== null && work.kind === 'novel' && `${place.minutesLeft} mnt lagi di bab ini`,
    work.readAt !== null && `Dibuka ${ago(work.readAt, now)}`,
  ].filter(Boolean);
  const left = place.minutesLeft !== null && work.kind === 'novel' && `sisa ${place.minutesLeft} mnt`;
  return (
    <article
      data-hue={work.hue}
      className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 rounded-sm border border-line bg-elevated p-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:grid-rows-[1fr_auto] sm:gap-x-6 sm:p-6 lg:col-span-8"
    >
      <Link href={workHref(work)} className="sm:row-span-2">
        <Cover hue={work.hue} cover={work.cover} alt={`Sampul ${work.title}`} sizes="(min-width: 640px) 176px, 96px" eager />
      </Link>
      <div className="flex min-w-0 flex-col gap-1 sm:gap-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-label uppercase text-hue">
            {genreLabel(work)}
            {work.status && <span className="max-sm:hidden"> · {STATUS[work.status]}</span>}
          </span>
          {work.started && <span className="shrink-0 text-body-sm tabular-nums text-muted max-sm:hidden">{work.percent}% dibaca</span>}
        </div>
        <h3 className="break-words text-title-lg sm:font-display sm:text-headline-sm lg:text-headline-lg">{work.title}</h3>
        <p className="text-body text-muted max-sm:hidden">{authorLabel(work)}</p>
        <p className="line-clamp-4 text-pretty text-body-sm text-muted sm:pt-1 sm:font-read sm:text-reading-sm sm:text-ink">
          Bab {current.number} · {current.title}
          {place.quote && <span className="max-sm:hidden">: {place.quote}</span>}
        </p>
        <p className="mt-auto text-body-sm font-semibold tabular-nums text-hue sm:hidden">
          {[work.started && `${work.percent}% dibaca`, left].filter(Boolean).join(' · ') || `${count(work.total)} bab`}
        </p>
      </div>
      <div className="col-span-2 flex flex-col gap-4 border-line sm:col-span-1 sm:border-t sm:pt-4">
        <Progress percent={work.percent} label={`Kemajuan ${work.title}`} thick />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-body-sm tabular-nums text-muted max-sm:hidden">{meta.join(' · ') || `${KIND[work.kind]} · ${count(work.total)} bab`}</span>
          <Link href={chapterHref(work, current.number)} className="btn w-full sm:w-auto">
            {work.started ? 'Lanjut' : 'Mulai'} Bab {current.number}
            <Icon name="arrow_forward" className="max-sm:hidden" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function SecondCard({ work }: { work: WorkCard }) {
  return (
    <article data-hue={work.hue} className="flex flex-1 flex-col justify-between gap-4 rounded-sm border border-line bg-elevated p-4 sm:p-6">
      <div className="flex gap-4">
        <Link href={workHref(work)} className="w-20 shrink-0">
          <Cover hue={work.hue} cover={work.cover} alt={`Sampul ${work.title}`} sizes="80px" eager />
        </Link>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-label uppercase text-hue">{genreLabel(work)}</span>
          <h3 className="break-words text-title-lg">{work.title}</h3>
          <p className="text-body-sm text-muted">{authorLabel(work)}</p>
          <p className="pt-1 text-body-sm tabular-nums text-muted">
            Bab {work.current!.number} dari {count(work.total)} · {work.percent}%
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Progress percent={work.percent} label={`Kemajuan ${work.title}`} />
        <Link href={chapterHref(work, work.current!.number)} className="btn-alt bg-bg">
          Lanjut Bab {work.current!.number}
        </Link>
      </div>
    </article>
  );
}
