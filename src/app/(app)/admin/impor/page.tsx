import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, percent } from '@/components/admin/bits';
import { AutoRefresh } from '@/components/auto-refresh';
import { Notices } from '@/components/notices';
import { Empty, PageHeader } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import type { ImportStatus } from '@/lib/db/schema';
import { IMPORT_STATUS, listImports, MAX_LINKS } from '@/lib/imports';
import { clock } from '@/lib/labels';
import { SubmitLinks } from './submit-links';

export const metadata: Metadata = { title: 'Impor' };

const KINDS = { metadata: 'Metadata', teks: 'Naskah', gambar: 'Gambar' } as const;

export default async function ImportsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status } = await searchParams;
  const chosen = status && status in IMPORT_STATUS ? (status as ImportStatus) : undefined;
  const jobs = listImports(getDb(), chosen);
  return (
    <>
      <PageHeader eyebrow="Antrean, hasil, dan catatan" title="Impor" />
      <Notices />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Daftar impor" className="flex min-w-0 flex-col gap-4">
          <nav aria-label="Saring impor" className="flex flex-wrap gap-2">
            <Link href="/admin/impor" aria-current={chosen ? undefined : 'true'} className="chip">
              Semua
            </Link>
            {Object.entries(IMPORT_STATUS).map(([value, label]) => (
              <Link key={value} href={`/admin/impor?status=${value}`} aria-current={chosen === value ? 'true' : undefined} className="chip">
                {label}
              </Link>
            ))}
          </nav>
          {jobs.length === 0 ? (
            <Empty icon="download" title="Belum ada impor di sini">
              Tempel tautan novel dari sumber yang terdaftar, atau unggah naskah dan gambar milikmu lewat halaman bab.
            </Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {jobs.map((job) => (
                <li key={job.id}>
                  <Link href={`/admin/impor/${job.id}`} className="flex flex-col gap-2 py-4 hover:text-primary">
                    <span className="flex items-center justify-between gap-4">
                      <span className="min-w-0 break-words text-title">{job.label}</span>
                      <Badge tone={job.status === 'gagal' ? 'awas' : job.status === 'tinjau' ? 'baik' : 'biasa'}>{IMPORT_STATUS[job.status]}</Badge>
                    </span>
                    <span className="text-body-sm tabular-nums text-muted">
                      {KINDS[job.kind]} · {job.source ?? 'Tanpa sumber'} · {clock(job.createdAt)}
                      {job.total > 0 && ` · ${job.done} dari ${job.total}`}
                      {job.attempts > 1 && ` · percobaan ke-${job.attempts}`}
                    </span>
                    {job.status === 'berjalan' && job.total > 0 && (
                      <span className="h-1 w-full overflow-hidden rounded-full bg-surface">
                        <span className="block h-full bg-primary" style={{ width: `${percent(job.done, job.total)}%` }} />
                      </span>
                    )}
                    {job.error && <span className="break-words text-body-sm font-semibold text-danger">{job.error}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="flex flex-col gap-6">
          <Card id="tautan" title="Impor Metadata">
            <SubmitLinks max={MAX_LINKS} />
          </Card>
          <Card id="aturan" title="Yang Diambil">
            <p className="text-body text-muted">
              Hanya judul, sinopsis, nama penulis, genre, status, dan tautan bab. Sampul, isi bab, dan terjemahan tidak ikut disalin. Setelah
              izinnya dicatat di halaman karya, isi babnya baru boleh diambil.
            </p>
            <Link href="/admin/sumber" className="link">
              Lihat aturan tiap sumber
            </Link>
          </Card>
        </aside>
      </div>
      {jobs.some((j) => j.status === 'antre' || j.status === 'berjalan') && <AutoRefresh />}
    </>
  );
}
