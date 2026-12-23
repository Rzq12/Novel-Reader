import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/admin/bits';
import { ConfirmForm } from '@/components/forms/confirm-form';
import { FilterBox } from '@/components/forms/filter-box';
import { Empty, PageHeader, Pager } from '@/components/ui/bits';
import { Cover } from '@/components/ui/cover';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { count, date, KIND, workHref } from '@/lib/labels';
import { RIGHTS } from '@/lib/rights';
import { listAdminWorks, type WorkFilter } from '@/lib/works';
import { changeVisibility, removeWork, restoreWork } from './actions';

export const metadata: Metadata = { title: 'Kelola karya' };

const FILTERS: [WorkFilter, string][] = [
  ['semua', 'Semua'],
  ['novel', 'Novel'],
  ['komik', 'Komik'],
  ['draf', 'Draf'],
  ['izin', 'Izin belum diperiksa'],
  ['sampah', 'Terhapus'],
];

export default async function WorksPage({ searchParams }: { searchParams: Promise<{ q?: string; saring?: string; hal?: string }> }) {
  await requireAdmin();
  const { q = '', saring, hal } = await searchParams;
  const filter = FILTERS.find(([id]) => id === saring)?.[0] ?? 'semua';
  const page = Math.max(1, Math.floor(Number(hal)) || 1);
  const { items, total, pages } = listAdminWorks(getDb(), { q, filter, page });
  const keep: Record<string, string> = filter === 'semua' ? {} : { saring: filter };
  return (
    <>
      <PageHeader eyebrow={`${count(total)} karya`} title="Karya">
        <div className="flex flex-wrap items-center gap-2">
          <FilterBox action="/admin/karya" value={q} label="Cari judul" live keep={keep} className="sm:w-64" />
          <Link href="/admin/karya/baru" className="btn">
            <Icon name="add" />
            Tambah karya
          </Link>
        </div>
      </PageHeader>
      <nav aria-label="Saring karya" className="flex flex-wrap gap-2">
        {FILTERS.map(([id, label]) => (
          <Link
            key={id}
            href={`/admin/karya?${new URLSearchParams({ ...(id !== 'semua' && { saring: id }), ...(q && { q }) })}`}
            aria-current={id === filter ? 'true' : undefined}
            className="chip"
          >
            {label}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <Empty icon="menu_book" title="Tidak ada karya di sini">
          Ubah penyaringnya, tambah karya baru, atau impor metadata dari sumber yang terdaftar.
        </Empty>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((w) => (
            <li key={w.id} data-hue={w.hue} className="flex flex-col justify-between gap-4 py-4 md:flex-row md:items-center">
              <div className="flex min-w-0 items-start gap-4">
                <div className="w-12 shrink-0">
                  <Cover hue={w.hue} cover={w.cover} alt="" sizes="48px" />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <Link href={`/admin/karya/${w.id}`} className="break-words text-title hover:text-hue">
                    {w.title}
                  </Link>
                  <p className="flex flex-wrap items-center gap-2">
                    <Badge>{KIND[w.kind]}</Badge>
                    <Badge tone={w.visibility === 'terbit' ? 'baik' : 'biasa'}>{w.visibility === 'terbit' ? 'Terbit' : 'Draf'}</Badge>
                    <Badge tone={w.rights === 'belum_diverifikasi' ? 'awas' : 'biasa'}>{RIGHTS[w.rights].label}</Badge>
                    {w.featured && <Badge tone="baik">Sorotan</Badge>}
                  </p>
                  <p className="text-body-sm tabular-nums text-muted">
                    {count(w.chapters)} bab · {count(w.withContent)} berisi
                    {w.kind === 'novel' && ` · ${count(w.translated)} terjemahan terbit`}
                    {w.waiting > 0 && ` · ${count(w.waiting)} perlu ditinjau`} · {w.source ?? 'Tanpa sumber'} · diubah {date(w.updatedAt)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {w.deleted ? (
                  <form action={restoreWork}>
                    <input type="hidden" name="id" value={w.id} />
                    <button type="submit" className="btn-alt px-4">
                      Pulihkan
                    </button>
                  </form>
                ) : (
                  <>
                    <Link href={workHref(w)} aria-label={`Lihat ${w.title}`} className="icon-btn">
                      <Icon name="visibility" />
                    </Link>
                    <Link href={`/admin/karya/${w.id}/bab`} className="btn-alt px-4">
                      <Icon name="toc" />
                      Bab
                    </Link>
                    <form action={changeVisibility}>
                      <input type="hidden" name="id" value={w.id} />
                      <input type="hidden" name="to" value={w.visibility === 'terbit' ? 'draf' : 'terbit'} />
                      <button type="submit" className="btn-alt px-4">
                        {w.visibility === 'terbit' ? 'Tarik' : 'Terbitkan'}
                      </button>
                    </form>
                    <ConfirmForm
                      action={removeWork}
                      fields={{ id: w.id }}
                      trigger={<Icon name="delete" />}
                      triggerLabel={`Hapus ${w.title}`}
                      triggerClass="icon-btn hover:text-danger"
                      title={`Hapus “${w.title}”?`}
                      confirm="Hapus karya"
                    >
                      Karya hilang dari katalog dan pustaka pembaca. Bab, posisi baca, dan penandanya disimpan, jadi masih bisa dipulihkan dari
                      saringan Terhapus.
                    </ConfirmForm>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        pages={pages}
        label="Halaman karya"
        href={(n) => `/admin/karya?${new URLSearchParams({ ...keep, ...(q && { q }), hal: String(n) })}`}
      />
    </>
  );
}
