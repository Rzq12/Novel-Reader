import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { updateChapterList } from '@/app/actions';
import { AutoRefresh } from '@/components/auto-refresh';
import { Notices } from '@/components/notices';
import { PageBody } from '@/components/shell/app-shell';
import { Panel, Progress } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { Icon } from '@/components/ui/icon';
import { SaveButton } from '@/components/work/cards';
import { ChapterRowSmall } from '@/components/work/chapter-row';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { authorLabel, chapterHref, chaptersHref, count, date, genreLabel, KIND, LANGUAGES, STATUS, workHref } from '@/lib/labels';
import { lastPlace } from '@/lib/library';
import { getNovelPage, listChapters, type NovelPage } from '@/lib/novels';

interface Props {
  params: Promise<{ jenis: string; id: string }>;
}
const KINDS = ['novel', 'komik'];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await requireSession();
  return { title: getNovelPage(getDb(), user, Number((await params).id))?.title ?? 'Karya tidak ditemukan' };
}

export default async function WorkPage({ params }: Props) {
  const user = await requireSession();
  const { jenis, id } = await params;
  const db = getDb();
  const work = KINDS.includes(jenis) ? getNovelPage(db, user, Number(id)) : null;
  if (!work) notFound();
  if (work.kind !== jenis) redirect(workHref(work));
  const admin = user.role === 'admin';
  const { current } = work;
  const place = work.started ? lastPlace(db, user, work.id) : null;
  const preview = current ? listChapters(db, user, work, { around: current.number }).chapters : [];
  const external = !work.readable && work.source?.url;

  return (
    <PageBody width="sedang" hue={work.hue}>
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <Link href="/" className="tap inline-flex items-center gap-1 text-label-lg text-muted hover:text-ink">
          <Icon name="arrow_back" />
          Kembali ke Pustaka
        </Link>
        {admin ? (
          <Link href={`/admin/karya/${work.id}`} className="link">
            <Icon name="edit" size={16} />
            Kelola karya
          </Link>
        ) : (
          <span className="text-label uppercase text-hue">{KIND[work.kind]}</span>
        )}
      </div>
      {admin && <Notices />}

      <section className="grid grid-cols-1 items-start gap-8 md:grid-cols-12">
        <div className="mx-auto w-full max-w-[280px] md:col-span-4 md:max-w-none">
          <div className="rounded-sm border border-hue/30 bg-elevated p-2">
            <Cover hue={work.hue} cover={work.cover} alt={`Sampul ${work.title}`} sizes="(min-width: 768px) 300px, 280px" eager className="border-0" />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-6 md:col-span-8">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="rounded-xs bg-hue px-2 py-1 text-label uppercase text-on-hue">{genreLabel(work)}</span>
              {work.status && <span className="text-body-sm text-muted">{STATUS[work.status]}</span>}
              <span className="text-body-sm tabular-nums text-muted">{count(work.total)} bab</span>
              {work.draft && <span className="rounded-xs border border-danger px-2 py-0.5 text-label-sm text-danger">Draf</span>}
            </div>
            <h1 className="text-balance break-words font-display text-display-sm lg:text-display-lg">{work.title}</h1>
            <p className="text-title-lg text-muted">Oleh {authorLabel(work)}</p>
          </div>

          {work.started && current && (
            <div className="flex flex-col gap-2 rounded-sm border border-line bg-elevated p-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-label-lg">Kemajuan membaca</span>
                <span className="text-body-sm font-semibold tabular-nums text-hue">
                  Bab {current.number} dari {count(work.total)} · {work.percent}%
                </span>
              </div>
              <Progress percent={work.percent} label="Kemajuan membaca" thick />
            </div>
          )}

          {!work.readable && (
            <Panel>Halaman ini hanya memuat keterangan karya. Isi babnya belum punya izin untuk ditampilkan di sini.</Panel>
          )}

          <div className="flex flex-wrap items-center gap-4">
            {external ? (
              <a href={external} target="_blank" rel="noreferrer noopener" className="btn gap-2 px-8 py-[15px]">
                <Icon name="open_in_new" size={20} />
                Baca di {work.source!.name}
              </a>
            ) : (
              current && (
                <Link href={chapterHref(work, current.number)} className="btn gap-2 px-8 py-[15px]">
                  <Icon name="menu_book" size={20} />
                  {work.started ? 'Lanjut membaca' : 'Mulai membaca'} (Bab {current.number})
                </Link>
              )
            )}
            <SaveButton work={work} size="besar" />
            {work.total > 0 && (
              <Link href={chaptersHref(work)} className="btn-alt border-transparent bg-transparent py-[15px] text-muted hover:text-ink">
                Daftar isi lengkap
              </Link>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h2 className="eyebrow">Sinopsis</h2>
            <p className="max-w-[680px] whitespace-pre-line text-pretty font-read text-reading-sm">
              {work.synopsis || 'Sinopsis belum tersedia.'}
            </p>
          </div>
          <Facts work={work} />
        </div>
      </section>

      <section aria-labelledby="bab" className="flex flex-col gap-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 id="bab" className="font-display text-headline-sm lg:text-headline-lg">
            Bab
          </h2>
          <div className="flex flex-wrap items-center gap-x-6">
            {admin && work.source?.url && (
              <form action={updateChapterList}>
                <input type="hidden" name="id" value={work.id} />
                <button type="submit" disabled={work.loading} className="link">
                  <Icon name="refresh" size={16} />
                  Perbarui daftar bab
                </button>
              </form>
            )}
            {work.total > 0 && (
              <Link href={chaptersHref(work)} className="link text-label-lg">
                Lihat semua {count(work.total)} bab
              </Link>
            )}
          </div>
        </div>
        {work.loading && <Panel>Mengambil daftar bab. Karya panjang bisa butuh beberapa menit.</Panel>}
        {admin && !work.loading && work.notice && <Panel>{work.notice}</Panel>}
        {preview.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {preview.map((chapter) => (
              <ChapterRowSmall key={chapter.id} work={work} chapter={chapter} minutesLeft={place?.minutesLeft ?? null} />
            ))}
          </ul>
        ) : (
          !work.loading && <p className="text-muted">Belum ada bab.</p>
        )}
      </section>
      {(work.loading || (admin && preview.some((c) => c.state === 'antre'))) && <AutoRefresh />}
    </PageBody>
  );
}

/** Keterangan tambahan. Yang tidak diketahui tidak ditampilkan. */
function Facts({ work }: { work: NovelPage }) {
  const terms = (list: { slug: string; name: string }[], key: 'genre' | 'tag') => (
    <span className="flex flex-wrap gap-x-3">
      {list.map(({ slug, name }) => (
        <Link key={slug} href={`/cari?${key}=${slug}`} className="link text-body font-normal tracking-normal text-ink underline decoration-line">
          {name}
        </Link>
      ))}
    </span>
  );
  const rows: [string, React.ReactNode][] = [
    ['Judul lain', work.titleAlt],
    ['Judul asli', work.titleOriginal],
    ['Ilustrator', work.artists.join(', ')],
    ['Penerbit', work.publisher],
    ['Tahun rilis', work.releaseYear],
    ['Bahasa', LANGUAGES[work.language] ?? work.language],
    ['Genre', work.genreLinks.length > 0 && terms(work.genreLinks, 'genre')],
    ['Tag', work.tags.length > 0 && terms(work.tags, 'tag')],
    ['Lisensi', work.license],
    [
      'Sumber',
      work.source &&
        (work.source.url ? (
          <a href={work.source.url} target="_blank" rel="noreferrer noopener" className="link text-body font-normal tracking-normal">
            {work.source.name}
            <Icon name="open_in_new" size={14} />
          </a>
        ) : (
          work.source.name
        )),
    ],
    ['Ditambahkan', date(work.addedAt)],
    ['Diperbarui', date(work.updatedAt)],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-2 border-t border-line pt-4 text-body sm:grid-cols-2">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-4">
            <dt className="w-24 shrink-0 text-body-sm text-muted">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
