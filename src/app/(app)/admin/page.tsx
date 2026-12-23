import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/admin/bits';
import { Notices } from '@/components/notices';
import { PageHeader, SectionTitle } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { adminCounts, IMPORT_STATUS, listImports } from '@/lib/imports';
import { usedToday } from '@/lib/jobs/quota';
import { ago, count } from '@/lib/labels';
import { getSettings } from '@/lib/settings';
import { listAdminWorks } from '@/lib/works';

export const metadata: Metadata = { title: 'Kelola' };

export default async function AdminPage() {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const n = adminCounts(db);
  const work: [string, number, string, string][] = [
    ['Impor perlu ditinjau', n.imports, '/admin/impor', 'Periksa hasilnya sebelum masuk katalog.'],
    ['Terjemahan perlu ditinjau', n.reviews, '/admin/terjemahan', 'Pembaca baru melihatnya setelah disetujui.'],
    ['Izin belum diperiksa', n.unverified, '/admin/karya?saring=izin', 'Isi babnya belum tampil ke pembaca.'],
    ['Impor gagal', n.failedImports, '/admin/impor?status=gagal', 'Lihat catatannya, lalu ulangi.'],
  ];
  const totals: [string, number, string][] = [
    ['Novel', n.novels, '/admin/karya?saring=novel'],
    ['Komik', n.comics, '/admin/karya?saring=komik'],
    ['Draf', n.drafts, '/admin/karya?saring=draf'],
    ['Pengguna aktif', n.users, '/admin/pengguna'],
  ];
  const recent = listAdminWorks(db).items.slice(0, 5);
  const imports = listImports(db, undefined, 5);
  return (
    <>
      <PageHeader eyebrow="Pengelolaan konten" title="Kelola">
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/karya/baru" className="btn">
            <Icon name="add" />
            Tambah karya
          </Link>
          <Link href="/admin/impor" className="btn-alt">
            <Icon name="download" />
            Impor
          </Link>
        </div>
      </PageHeader>
      <Notices />
      <section aria-labelledby="tugas" className="flex flex-col gap-4">
        <SectionTitle id="tugas" title="Menunggu Tindakan" />
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {work.map(([label, value, href, note]) => (
            <li key={label}>
              <Link href={href} className="flex h-full flex-col gap-1 rounded-sm border border-line bg-elevated p-4 transition-colors duration-[120ms] hover:border-muted">
                <span className={`font-display text-headline-lg tabular-nums ${value > 0 ? 'text-primary' : 'text-muted'}`}>{count(value)}</span>
                <span className="text-title">{label}</span>
                <span className="text-body-sm text-muted">{note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="katalog" className="flex flex-col gap-4">
        <SectionTitle id="katalog" title="Isi Katalog">
          <span className="text-body-sm tabular-nums text-muted">
            {count(n.queued)} pekerjaan di antrean · {usedToday(db, now)} dari {getSettings(db).dailyLimit} bab AI hari ini
          </span>
        </SectionTitle>
        <ul className="grid grid-cols-2 gap-x-6 sm:grid-cols-4">
          {totals.map(([label, value, href]) => (
            <li key={label}>
              <Link href={href} className="flex items-baseline justify-between gap-4 border-b border-line py-3 hover:text-primary">
                <span className="text-body">{label}</span>
                <span className="font-display text-headline-md tabular-nums">{count(value)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section aria-labelledby="karya" className="flex min-w-0 flex-col gap-2">
          <SectionTitle id="karya" title="Terakhir Diubah">
            <Link href="/admin/karya" className="link">
              Semua karya
            </Link>
          </SectionTitle>
          <ul className="divide-y divide-line">
            {recent.map((w) => (
              <li key={w.id}>
                <Link href={`/admin/karya/${w.id}`} className="flex items-center justify-between gap-4 py-3 hover:text-primary">
                  <span className="min-w-0 break-words text-title">{w.title}</span>
                  <span className="shrink-0 text-body-sm text-muted">{ago(w.updatedAt, now.getTime())}</span>
                </Link>
              </li>
            ))}
            {recent.length === 0 && <li className="py-3 text-muted">Belum ada karya.</li>}
          </ul>
        </section>
        <section aria-labelledby="impor" className="flex min-w-0 flex-col gap-2">
          <SectionTitle id="impor" title="Impor Terbaru">
            <Link href="/admin/impor" className="link">
              Semua impor
            </Link>
          </SectionTitle>
          <ul className="divide-y divide-line">
            {imports.map((job) => (
              <li key={job.id}>
                <Link href={`/admin/impor/${job.id}`} className="flex items-center justify-between gap-4 py-3 hover:text-primary">
                  <span className="min-w-0 break-words text-title">{job.label}</span>
                  <Badge tone={job.status === 'gagal' ? 'awas' : job.status === 'tinjau' ? 'baik' : 'biasa'}>{IMPORT_STATUS[job.status]}</Badge>
                </Link>
              </li>
            ))}
            {imports.length === 0 && <li className="py-3 text-muted">Belum ada impor.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
