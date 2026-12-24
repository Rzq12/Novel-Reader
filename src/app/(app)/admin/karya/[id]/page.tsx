import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { updateChapterList } from '@/app/actions';
import { ActionForm } from '@/components/admin/action-form';
import { Badge, Card } from '@/components/admin/bits';
import { ConfirmForm } from '@/components/forms/confirm-form';
import { PageHeader, Panel } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { count, KIND, workHref } from '@/lib/labels';
import { RIGHTS } from '@/lib/rights';
import { getSettings } from '@/lib/settings';
import { getEditableWork, listTerms } from '@/lib/works';
import { approveClean, changeFeatured, changeVisibility, removeWork, restoreWork, translateAll } from '../actions';
import { WorkForm } from '../work-form';

export const metadata: Metadata = { title: 'Ubah karya' };

export default async function EditWorkPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const db = getDb();
  const work = getEditableWork(db, Number((await params).id));
  if (!work) notFound();
  const names = (type: 'genre' | 'orang') => listTerms(db, type).map((t) => t.name);
  const live = work.visibility === 'terbit';
  const kind = work.kind as 'novel' | 'komik';
  return (
    <>
      <PageHeader eyebrow={`${KIND[kind]} nomor ${work.id}`} title={work.title}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={live ? 'baik' : 'biasa'}>{live ? 'Terbit' : 'Draf'}</Badge>
          <Badge tone={work.allowed ? 'baik' : 'awas'}>{RIGHTS[work.rights as keyof typeof RIGHTS].label}</Badge>
        </div>
      </PageHeader>
      {work.deleted && (
        <Panel
          tone="galat"
          action={
            <form action={restoreWork}>
              <input type="hidden" name="id" value={work.id} />
              <button type="submit" className="btn-alt">
                Pulihkan
              </button>
            </form>
          }
        >
          Karya ini sudah dihapus dan tidak terlihat oleh siapa pun.
        </Panel>
      )}
      {work.notice && <Panel>{work.notice}</Panel>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <WorkForm key={work.id} work={work} genres={names('genre')} people={names('orang')} />
        <aside className="flex flex-col gap-6 lg:sticky lg:top-12">
          <Card id="bab" title="Bab">
            <div className="flex flex-col gap-2">
              <Link href={`/admin/karya/${work.id}/bab`} className="btn">
                <Icon name="toc" />
                Kelola bab
              </Link>
              {!work.deleted && (
                <Link href={workHref({ id: work.id, kind })} className="btn-alt">
                  <Icon name="visibility" />
                  Lihat halaman karya
                </Link>
              )}
              {work.automatic && (
                <form action={updateChapterList}>
                  <input type="hidden" name="id" value={work.id} />
                  <button type="submit" className="btn-alt w-full">
                    <Icon name="refresh" />
                    Perbarui daftar bab
                  </button>
                </form>
              )}
            </div>
          </Card>
          {kind === 'novel' && (
            <Card id="terjemahan" title="Terjemahan">
              {work.translatable ? (
                <>
                  <p className="text-body tabular-nums">
                    {count(work.translated)} dari {count(work.chapters)} bab sudah diterjemahkan.
                    {work.translated + work.failed < work.chapters && getSettings(db).autoAll && (
                      <span className="text-muted"> Sisanya dikerjakan otomatis sesuai batas harian.</span>
                    )}
                    {work.failed > 0 && <span className="text-danger"> {count(work.failed)} bab gagal dan perlu diulang dari halaman babnya.</span>}
                  </p>
                  <ActionForm action={translateAll} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={work.id} />
                    <button type="submit" className="btn-alt">
                      <Icon name="translate" />
                      Terjemahkan semua bab
                    </button>
                  </ActionForm>
                  {work.reviewed && (
                    <>
                      <ActionForm action={approveClean} className="flex flex-col gap-2">
                        <input type="hidden" name="id" value={work.id} />
                        <button type="submit" className="btn-alt">
                          <Icon name="check" />
                          Terbitkan yang tanpa peringatan
                        </button>
                      </ActionForm>
                      <Link href={`/admin/terjemahan?karya=${work.id}`} className="link">
                        Tinjau satu per satu
                      </Link>
                    </>
                  )}
                </>
              ) : (
                <p className="text-body text-muted">
                  {work.language === 'id' ? 'Naskah karya ini sudah berbahasa Indonesia.' : 'Terjemahan aktif setelah izinnya dicatat dan disimpan.'}
                </p>
              )}
              <Link href={`/admin/karya/${work.id}/istilah`} className="link">
                Daftar istilah
              </Link>
            </Card>
          )}
          <Card id="tampil" title="Penayangan">
            <div className="flex flex-col gap-2">
              <form action={changeVisibility}>
                <input type="hidden" name="id" value={work.id} />
                <input type="hidden" name="to" value={live ? 'draf' : 'terbit'} />
                <button type="submit" className="btn-alt w-full">
                  <Icon name={live ? 'visibility_off' : 'visibility'} />
                  {live ? 'Tarik dari katalog' : 'Terbitkan karya'}
                </button>
              </form>
              <form action={changeFeatured}>
                <input type="hidden" name="id" value={work.id} />
                <input type="hidden" name="to" value={work.featured ? '0' : '1'} />
                <button type="submit" className="btn-alt w-full">
                  <Icon name={work.featured ? 'star-fill' : 'star'} />
                  {work.featured ? 'Lepas dari sorotan' : 'Jadikan sorotan'}
                </button>
              </form>
              {!work.deleted && (
                <ConfirmForm
                  action={removeWork}
                  fields={{ id: work.id }}
                  trigger={
                    <>
                      <Icon name="delete" />
                      Hapus karya
                    </>
                  }
                  title={`Hapus “${work.title}”?`}
                  confirm="Hapus karya"
                >
                  Karya hilang dari katalog dan pustaka pembaca. Datanya disimpan, jadi masih bisa dipulihkan.
                </ConfirmForm>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}
