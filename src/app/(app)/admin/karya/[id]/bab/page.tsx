import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/admin/action-form';
import { Badge, Card } from '@/components/admin/bits';
import { Uploader } from '@/components/admin/uploader';
import { PageHeader, Pager, Panel } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { STATES } from '@/components/work/chapter-row';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { count } from '@/lib/labels';
import { chapterOptions, getNovelPage, listChapters } from '@/lib/novels';
import { getEditableWork } from '@/lib/works';
import { addChapter, changeChapters } from './actions';

export const metadata: Metadata = { title: 'Kelola bab' };

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ hal?: string }>;
}

export default async function ManageChaptersPage({ params, searchParams }: Props) {
  const user = await requireAdmin();
  const db = getDb();
  const id = Number((await params).id);
  const work = getNovelPage(db, user, id);
  const allowed = getEditableWork(db, id)?.allowed ?? false;
  if (!work) notFound();
  const wanted = Math.max(1, Math.floor(Number((await searchParams).hal)) || 1);
  const { page, pages, chapters } = listChapters(db, user, work, { wanted });
  const comic = work.kind === 'komik';
  const nextNumber = (chapterOptions(db, user, id).at(-1)?.number ?? 0) + 1;
  return (
    <>
      <PageHeader eyebrow={`${count(work.total)} bab`} title={work.title}>
        <Link href={`/admin/karya/${id}`} className="btn-alt">
          <Icon name="arrow_back" />
          Data karya
        </Link>
      </PageHeader>
      {!allowed && (
        <Panel
          action={
            <Link href={`/admin/karya/${id}#izin`} className="link">
              Catat izin
            </Link>
          }
        >
          Izin isi karya ini belum dicatat. Bab hanya berupa judul dan tautan sampai izinnya diisi.
        </Panel>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Daftar bab" className="flex min-w-0 flex-col gap-4">
          {chapters.length === 0 ? (
            <p className="rounded-sm border border-line bg-elevated p-6 text-muted">Belum ada bab. Tambahkan lewat formulir di halaman ini.</p>
          ) : (
            <ActionForm action={changeChapters} label="Tindakan untuk bab yang dipilih" className="flex flex-col gap-4">
              <input type="hidden" name="work" value={id} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body-sm text-muted">Bab yang dicentang:</span>
                <button type="submit" name="to" value="terbit" className="btn-alt px-4">
                  Terbitkan
                </button>
                <button type="submit" name="to" value="draf" className="btn-alt px-4">
                  Jadikan draf
                </button>
                <button type="submit" name="to" value="semua" className="btn-alt px-4">
                  Terbitkan semua draf
                </button>
              </div>
              <ul className="order-first divide-y divide-line border-y border-line">
                {chapters.map((c) => (
                  <li key={c.id} className="flex items-center gap-4 py-3">
                    <label className="tap flex items-center">
                      <span className="sr-only">Pilih bab {c.number}</span>
                      <input type="checkbox" name="chapter" value={c.id} />
                    </label>
                    <Link href={`/admin/karya/${id}/bab/${c.id}`} className="flex min-w-0 flex-1 items-baseline gap-4 hover:text-primary">
                      <span className="w-10 shrink-0 font-display text-headline-md tabular-nums text-muted">{c.number}</span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="break-words text-title">{c.title}</span>
                        <span className="flex flex-wrap items-center gap-2">
                          {c.draft && <Badge>Draf</Badge>}
                          <Badge tone={c.state === 'gagal' ? 'awas' : 'biasa'}>{comic && c.pages > 0 ? `${c.pages} halaman` : STATES[c.state]}</Badge>
                          {c.review && <Badge tone="baik">Perlu ditinjau</Badge>}
                        </span>
                      </span>
                    </Link>
                    <Icon name="chevron_right" size={20} className="text-muted" />
                  </li>
                ))}
              </ul>
            </ActionForm>
          )}
          <Pager page={page} pages={pages} label="Halaman daftar bab" href={(n) => `/admin/karya/${id}/bab?hal=${n}`} />
        </section>
        <aside className="flex flex-col gap-6">
          {allowed && (
            <Card id="unggah" title={comic ? 'Unggah Bab Komik' : 'Unggah Naskah'}>
              <Uploader novelId={id} kind={work.kind} nextNumber={nextNumber} />
            </Card>
          )}
          <Card id="satu" title="Tambah Satu Bab">
            <ActionForm action={addChapter} clear label="Tambah satu bab" className="flex flex-col gap-4">
              <input type="hidden" name="work" value={id} />
              <label className="flex flex-col gap-1 text-label">
                Nomor
                <input name="number" type="number" min={0} required defaultValue={nextNumber} key={nextNumber} className="field" />
              </label>
              <label className="flex flex-col gap-1 text-label">
                Judul
                <input name="title" maxLength={300} className="field" />
              </label>
              {!comic && allowed && (
                <label className="flex flex-col gap-1 text-label">
                  Isi bab
                  <textarea name="text" rows={6} placeholder="Pisahkan paragraf dengan baris kosong." className="field" />
                </label>
              )}
              <button type="submit" className="btn-alt">
                <Icon name="add" />
                Tambah bab
              </button>
            </ActionForm>
          </Card>
        </aside>
      </div>
    </>
  );
}
