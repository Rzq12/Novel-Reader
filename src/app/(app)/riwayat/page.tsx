import type { Metadata } from 'next';
import Link from 'next/link';
import { forgetHistory } from '@/app/actions';
import { ConfirmForm } from '@/components/forms/confirm-form';
import { PageBody } from '@/components/shell/app-shell';
import { Empty, PageHeader, Pager } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { requireSession } from '@/lib/auth/guard';
import { listLibrary } from '@/lib/catalog';
import { getDb } from '@/lib/db/client';
import { ago, chapterHref, clock, count, date, duration, workHref } from '@/lib/labels';
import { listHistory, readingStats } from '@/lib/library';

export const metadata: Metadata = { title: 'Riwayat' };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ hal?: string }> }) {
  const user = await requireSession();
  const db = getDb();
  const now = new Date();
  const { groups, page, pages } = listHistory(db, user, now, Number((await searchParams).hal) || 1);
  const stats = readingStats(db, user.id, now);
  const works = new Map(listLibrary(db, user).map((w) => [w.id, w]));
  return (
    <PageBody width="sedang">
      <PageHeader eyebrow={`Tujuh hari ini: ${duration(stats.weekMinutes)}, ${count(stats.weekChapters)} bab`} title="Riwayat Baca">
        {groups.length > 0 && (
          <ConfirmForm
            action={forgetHistory}
            trigger="Hapus riwayat"
            triggerClass="chip hover:text-danger"
            title="Hapus semua riwayat baca?"
            confirm="Hapus riwayat"
          >
            Catatan waktu baca akan hilang dan tidak bisa dikembalikan. Posisi baca dan penanda tetap ada.
          </ConfirmForm>
        )}
      </PageHeader>
      {groups.length === 0 ? (
        <Empty
          icon="history"
          title="Belum ada riwayat"
          action={
            <Link href="/" className="btn">
              Kembali ke Pustaka
            </Link>
          }
        >
          Bab yang dibuka akan tercatat di sini beserta lama membacanya.
        </Empty>
      ) : (
        groups.map(({ label, entries }, group) => (
          <section key={label} aria-label={label} className="flex flex-col gap-4">
            <h2 className="eyebrow tabular-nums tracking-wider">
              {label}
              {(label === 'Hari ini' || label === 'Kemarin') && ` · ${date(entries[0]!.lastAt)}`}
            </h2>
            <ul className="divide-y divide-line border-y border-line">
              {entries.map((entry, i) => {
                const work = { kind: entry.kind, id: entry.novelId };
                return (
                  <li key={entry.id} data-hue={entry.hue} className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-center sm:gap-6">
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="w-14 shrink-0">
                        <Cover hue={entry.hue} cover={entry.cover} alt="" sizes="56px" />
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <h3 className="break-words text-title-lg">
                            <Link href={workHref(work)} className="hover:text-hue">
                              {entry.novelTitle}
                            </Link>
                          </h3>
                          <span className="text-label-sm tabular-nums text-hue">{works.get(entry.novelId)?.percent ?? 0}%</span>
                        </div>
                        <p className="break-words text-body text-muted">
                          Terakhir dibaca: Bab {entry.number} · {entry.title}
                        </p>
                        <span className="text-body-sm tabular-nums text-muted">
                          {label === 'Hari ini' ? `Dibuka ${ago(entry.lastAt, now.getTime())}` : clock(entry.lastAt)}
                          {entry.minutes > 0 && ` · ${duration(entry.minutes)} membaca`}
                        </span>
                      </div>
                    </div>
                    <Link href={chapterHref(work, entry.number)} className={`${group === 0 && i === 0 ? 'btn' : 'btn-alt'} shrink-0`}>
                      {works.get(entry.novelId)?.completed ? 'Baca lagi' : 'Lanjut membaca'}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <Pager page={page} pages={pages} label="Halaman riwayat" href={(n) => `/riwayat?hal=${n}`} />
    </PageBody>
  );
}
