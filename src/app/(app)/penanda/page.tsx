import type { Metadata } from 'next';
import Link from 'next/link';
import { removeMark, saveToLibrary } from '@/app/actions';
import { PageBody } from '@/components/shell/app-shell';
import { Empty, PageHeader } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { Icon } from '@/components/ui/icon';
import { chapterCount, ReadLink } from '@/components/work/cards';
import { requireSession } from '@/lib/auth/guard';
import { listLibrary } from '@/lib/catalog';
import { getDb } from '@/lib/db/client';
import { authorLabel, chapterHref, date, genreLabel, workHref } from '@/lib/labels';
import { listChapterMarks } from '@/lib/library';

export const metadata: Metadata = { title: 'Penanda' };

export default async function BookmarksPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireSession();
  const works = (await searchParams).tab === 'karya';
  const db = getDb();
  const marks = listChapterMarks(db, user);
  const saved = listLibrary(db, user).filter((w) => w.saved);
  const tab = (label: string, href: string, current: boolean) => (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className="tap inline-flex items-center border-b-2 border-transparent pb-2 text-label-lg tabular-nums text-muted hover:text-ink aria-[current]:border-primary aria-[current]:text-ink"
    >
      {label}
    </Link>
  );
  return (
    <PageBody width="sedang">
      <PageHeader eyebrow="Catatan baca pribadi" title="Penanda" />
      <div className="flex flex-col gap-6 lg:-mt-4">
        <nav aria-label="Jenis penanda" className="flex items-center gap-6 border-b border-line">
          {tab(`Bab (${marks.length})`, '/penanda', !works)}
          {tab(`Karya (${saved.length})`, '/penanda?tab=karya', works)}
        </nav>
        {(works ? saved : marks).length === 0 ? (
          <Empty
            icon="bookmark"
            title={works ? 'Belum ada karya yang disimpan' : 'Belum ada bab yang ditandai'}
            action={
              <Link href={works ? '/jelajah' : '/'} className="btn">
                {works ? 'Jelajahi karya' : 'Kembali ke Pustaka'}
              </Link>
            }
          >
            {works
              ? 'Tekan Simpan ke Pustaka di halaman karya supaya mudah ditemukan lagi.'
              : 'Tekan ikon penanda saat membaca untuk menyimpan bab beserta paragraf yang sedang dibaca.'}
          </Empty>
        ) : works ? (
          <ul className="divide-y divide-line border-b border-line">
            {saved.map((work) => (
              <li key={work.id} data-hue={work.hue} className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-center sm:gap-6">
                <div className="flex min-w-0 items-start gap-4">
                  <div className="w-12 shrink-0">
                    <Cover hue={work.hue} cover={work.cover} alt="" sizes="48px" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-label-sm uppercase text-hue">{genreLabel(work)}</span>
                    <h2 className="break-words text-title-lg">
                      <Link href={workHref(work)} className="hover:text-hue">
                        {work.title}
                      </Link>
                    </h2>
                    <p className="text-body-sm text-muted">
                      {authorLabel(work)} · {chapterCount(work)}
                      {work.started && ` · ${work.percent}% dibaca`}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ReadLink work={work} className="btn-alt px-4" />
                  <form action={saveToLibrary}>
                    <input type="hidden" name="id" value={work.id} />
                    <input type="hidden" name="saved" value="0" />
                    <RemoveButton label={`Hapus ${work.title} dari simpanan`} />
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="divide-y divide-line border-b border-line">
            {marks.map((mark, i) => {
              const href = `${chapterHref({ kind: mark.kind, id: mark.novelId }, mark.number)}#p${mark.paragraph}`;
              return (
                <li key={mark.chapterId} data-hue={mark.hue} className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-center sm:gap-6">
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="w-12 shrink-0">
                      <Cover hue={mark.hue} cover={mark.cover} alt="" sizes="48px" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-body-sm text-muted">
                        <span className="text-label-sm uppercase text-hue">{mark.novelTitle}</span>
                        <span className="tabular-nums"> · Disimpan {date(mark.savedAt)}</span>
                      </p>
                      <h2 className="break-words text-title-lg">
                        <Link href={href} className="hover:text-hue">
                          Bab {mark.number} · {mark.title}
                        </Link>
                      </h2>
                      {mark.quote && <p className="line-clamp-2 max-w-[680px] font-read text-reading-sm text-muted">{mark.quote}</p>}
                      {mark.kind === 'komik' && <p className="text-body-sm text-muted">Halaman {mark.paragraph + 1}</p>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link href={href} className={`${i === 0 ? 'btn' : 'btn-alt'} px-4`}>
                      Buka bab
                    </Link>
                    <form action={removeMark}>
                      <input type="hidden" name="chapter" value={mark.chapterId} />
                      <RemoveButton label={`Hapus penanda bab ${mark.number} ${mark.novelTitle}`} />
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PageBody>
  );
}

function RemoveButton({ label }: { label: string }) {
  return (
    <button type="submit" aria-label={label} className="icon-btn border border-line hover:text-danger">
      <Icon name="bookmark_remove" />
    </button>
  );
}
