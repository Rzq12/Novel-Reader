import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ActionForm } from '@/components/admin/action-form';
import { Badge, Card } from '@/components/admin/bits';
import { AutoRefresh } from '@/components/auto-refresh';
import { PageHeader, Panel } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { getImport, IMPORT_STATUS, listLogs } from '@/lib/imports';
import { clock, count, STATUS } from '@/lib/labels';
import { acceptImport, refuseImport, repeatImport } from '../actions';

export const metadata: Metadata = { title: 'Rincian impor' };

const PREVIEW = 20;

export default async function ImportPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const db = getDb();
  const job = getImport(db, Number((await params).id));
  if (!job) notFound();
  const logs = listLogs(db, job.id);
  const { draft } = job;
  const id = <input type="hidden" name="id" value={job.id} />;
  const rows: [string, ReactNode][] = draft
    ? [
        ['Judul', draft.title],
        ['Judul lain', draft.titleAlt],
        ['Judul asli', draft.titleOriginal],
        ['Penulis', draft.authors.join(', ')],
        ['Ilustrator', draft.artists.join(', ')],
        ['Genre', draft.genres.join(', ')],
        ['Tag', draft.tags.join(', ')],
        ['Status', draft.status && STATUS[draft.status]],
        ['Tahun rilis', draft.releaseYear],
        ['Sinopsis', draft.synopsis],
        ['Bab', `${count(draft.chapters.length)} tautan${draft.skipped > 0 ? `, ${count(draft.skipped)} bab berbayar dilewati` : ''}`],
      ]
    : [];
  return (
    <>
      <PageHeader eyebrow={`Impor nomor ${job.id}`} title={job.label}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={job.status === 'gagal' ? 'awas' : job.status === 'tinjau' ? 'baik' : 'biasa'}>{IMPORT_STATUS[job.status]}</Badge>
          <Link href="/admin/impor" className="btn-alt">
            <Icon name="arrow_back" />
            Semua impor
          </Link>
        </div>
      </PageHeader>
      {job.error && <Panel tone="galat">{job.error}</Panel>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {draft && (
            <Card id="hasil" title="Hasil yang Ditemukan">
              <dl className="flex flex-col gap-2 text-body">
                {rows.map(([label, value]) => (
                  <div key={label} className="grid gap-x-4 sm:grid-cols-[7rem_1fr]">
                    <dt className="text-muted">{label}</dt>
                    <dd className={`whitespace-pre-line break-words ${value ? '' : 'text-muted'}`}>{value || 'Tidak dicantumkan sumber'}</dd>
                  </div>
                ))}
              </dl>
              {draft.chapters.length > 0 && (
                <details>
                  <summary className="link">Contoh tautan bab</summary>
                  <ul className="mt-2 divide-y divide-line border-y border-line text-body-sm">
                    {draft.chapters.slice(0, PREVIEW).map((c) => (
                      <li key={c.number} className="flex items-center gap-4">
                        <span className="w-10 shrink-0 tabular-nums text-muted">{c.number}</span>
                        <a
                          href={c.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="tap flex min-w-0 flex-1 items-center py-2 break-words hover:text-primary"
                        >
                          {c.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          )}
          <Card id="catatan" title="Catatan">
            {logs.length === 0 && <p className="text-muted">Belum ada catatan.</p>}
            <ol className="flex flex-col divide-y divide-line text-body-sm">
              {logs.map((log) => (
                <li key={log.id} className="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
                  <span className="tabular-nums text-muted">{clock(log.at)}</span>
                  <span className={`break-words ${log.level === 'galat' ? 'font-semibold text-danger' : ''}`}>{log.message}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <aside className="flex flex-col gap-6">
          <Card id="tindakan" title="Tindakan">
            {job.status === 'tinjau' && (
              <>
                <p className="text-body text-muted">Periksa datanya. Setelah disetujui, karya masih bisa disunting.</p>
                <ActionForm action={acceptImport} className="flex flex-col gap-2">
                  {id}
                  <label className="tap flex cursor-pointer items-start gap-3">
                    <input type="checkbox" name="private" />
                    <span className="text-body">
                      <strong className="font-semibold">Bacaan pribadi.</strong>{' '}
                      <span className="text-muted">Isi babnya diambil dan diterjemahkan, dan hanya admin yang bisa membacanya.</span>
                    </span>
                  </label>
                  <button type="submit" name="publish" value="1" className="btn">
                    Setujui dan terbitkan
                  </button>
                  <button type="submit" name="publish" value="0" className="btn-alt">
                    Setujui sebagai draf
                  </button>
                </ActionForm>
                <ActionForm action={refuseImport} className="flex flex-col gap-2">
                  {id}
                  <button type="submit" className="btn-danger">
                    Tolak
                  </button>
                </ActionForm>
              </>
            )}
            {job.kind === 'metadata' && (job.status === 'gagal' || job.status === 'ditolak') && (
              <ActionForm action={repeatImport} className="flex flex-col gap-2">
                {id}
                <button type="submit" className="btn">
                  <Icon name="refresh" />
                  Ulangi impor
                </button>
              </ActionForm>
            )}
            {job.novelId && (
              <Link href={`/admin/karya/${job.novelId}${job.chapterId ? `/bab/${job.chapterId}` : ''}`} className="btn-alt">
                Buka {job.chapterId ? 'bab' : 'karya'}
              </Link>
            )}
            {job.url && (
              <a href={job.url} target="_blank" rel="noreferrer noopener" className="link">
                Lihat di sumber
                <Icon name="open_in_new" size={14} />
              </a>
            )}
            {job.total > 0 && (
              <p className="text-body-sm tabular-nums text-muted">
                {job.done} dari {job.total} {job.kind === 'metadata' ? 'halaman daftar bab' : 'berkas'}
              </p>
            )}
          </Card>
        </aside>
      </div>
      {(job.status === 'antre' || job.status === 'berjalan') && <AutoRefresh />}
    </>
  );
}
