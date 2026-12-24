import { and, eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/admin/action-form';
import { Badge, Card } from '@/components/admin/bits';
import { PageArranger } from '@/components/admin/page-arranger';
import { Uploader } from '@/components/admin/uploader';
import { Versions } from '@/components/admin/versions';
import { AutoRefresh } from '@/components/auto-refresh';
import { ConfirmForm } from '@/components/forms/confirm-form';
import { PageHeader, Panel } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { chapters, novels } from '@/lib/db/schema';
import { chapterState } from '@/lib/jobs/reading';
import { chapterHref } from '@/lib/labels';
import { fromParagraphs } from '@/lib/manuscript';
import { canTranslate, canUseContent, needsReview } from '@/lib/rights';
import { listVersions } from '@/lib/translations';
import { listPages } from '@/lib/works';
import { translateAgain } from '../../../../terjemahan/actions';
import { changeChapters, editChapter, removeChapter, savePages } from '../actions';

export const metadata: Metadata = { title: 'Ubah bab' };

export default async function EditChapterPage({ params }: { params: Promise<{ id: string; chapter: string }> }) {
  await requireAdmin();
  const db = getDb();
  const { id, chapter: chapterId } = await params;
  const row = db
    .select({ novel: novels, chapter: chapters })
    .from(chapters)
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(and(eq(chapters.id, Number(chapterId)), eq(chapters.novelId, Number(id))))
    .get();
  if (!row) notFound();
  const { novel, chapter } = row;
  const comic = novel.kind === 'komik';
  const allowed = canUseContent(novel);
  const state = chapterState(db, chapter.id);
  const versions = comic ? [] : listVersions(db, chapter.id);
  const problem = chapter.fetchError ?? chapter.translateError;
  const live = chapter.visibility === 'terbit';
  const ids = (
    <>
      <input type="hidden" name="work" value={novel.id} />
      <input type="hidden" name="chapter" value={chapter.id} />
    </>
  );
  return (
    <>
      <PageHeader eyebrow={novel.title} title={`Bab ${chapter.number}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={live ? 'baik' : 'biasa'}>{live ? 'Terbit' : 'Draf'}</Badge>
          <Link href={`/admin/karya/${novel.id}/bab`} className="btn-alt">
            <Icon name="arrow_back" />
            Semua bab
          </Link>
        </div>
      </PageHeader>
      {problem && <Panel tone="galat">{problem}</Panel>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card id="naskah" title={comic ? 'Data Bab' : 'Naskah Asli'}>
            <ActionForm action={editChapter} label="Ubah bab" className="flex flex-col items-start gap-4">
              {ids}
              <div className="grid w-full grid-cols-[6rem_1fr] gap-4">
                <label className="flex flex-col gap-1 text-label">
                  Nomor
                  <input name="number" type="number" min={0} required defaultValue={chapter.number} className="field" />
                </label>
                <label className="flex flex-col gap-1 text-label">
                  Judul
                  <input name="title" maxLength={300} defaultValue={chapter.titleSrc} className="field" />
                </label>
              </div>
              {!comic && allowed && (
                <label className="flex w-full flex-col gap-1 text-label">
                  Isi bab
                  <textarea
                    name="text"
                    rows={14}
                    lang={novel.language}
                    defaultValue={fromParagraphs(chapter.paragraphsSrc ?? [])}
                    placeholder="Pisahkan paragraf dengan baris kosong."
                    className="field font-read text-reading-sm font-normal"
                  />
                </label>
              )}
              {!allowed && <p className="text-body text-muted">Isi bab baru bisa diisi setelah izin karya dicatat.</p>}
              <button type="submit" className="btn">
                Simpan bab
              </button>
            </ActionForm>
          </Card>
          {comic && (
            <Card id="halaman" title="Halaman">
              <PageArranger key={listPages(db, chapter.id).map((p) => p.id).join()} chapterId={chapter.id} pages={listPages(db, chapter.id)} action={savePages} />
              {allowed && (
                <div className="border-t border-line pt-4">
                  <h3 className="mb-4 text-title">Tambah halaman</h3>
                  <Uploader novelId={novel.id} kind="komik" chapter={chapter.number} nextNumber={chapter.number} />
                </div>
              )}
            </Card>
          )}
          {!comic && <Versions chapterId={chapter.id} source={chapter.paragraphsSrc} titleSrc={chapter.titleSrc} versions={versions} allowed={canTranslate(novel)} reviewed={needsReview(novel)} />}
        </div>
        <aside className="flex flex-col gap-6">
          <Card id="tayang" title="Penayangan">
            <div className="flex flex-col gap-2">
              <ActionForm action={changeChapters} className="flex flex-col gap-2">
                {ids}
                <button type="submit" name="to" value={live ? 'draf' : 'terbit'} className={live ? 'btn-alt' : 'btn'}>
                  {live ? 'Jadikan draf' : 'Terbitkan bab'}
                </button>
              </ActionForm>
              <Link href={chapterHref({ id: novel.id, kind: novel.kind }, chapter.number)} className="btn-alt">
                <Icon name="visibility" />
                Buka di halaman baca
              </Link>
              {chapter.url && (
                <a href={chapter.url} target="_blank" rel="noreferrer noopener" className="link">
                  Lihat di sumber
                  <Icon name="open_in_new" size={14} />
                </a>
              )}
            </div>
          </Card>
          {!comic && canTranslate(novel) && chapter.paragraphsSrc && (
            <Card id="terjemah" title="Terjemahan AI">
              {state === 'antre' ? (
                <p>Sedang di antrean.</p>
              ) : (
                <ActionForm action={translateAgain} className="flex flex-col gap-2">
                  <input type="hidden" name="chapter" value={chapter.id} />
                  <button type="submit" className="btn-alt">
                    <Icon name="translate" />
                    {versions.length > 0 ? 'Terjemahkan ulang' : 'Terjemahkan bab'}
                  </button>
                  <p className="text-body-sm text-muted">Memotong satu bab dari batas harian.{needsReview(novel) && ' Hasilnya menunggu tinjauan.'}</p>
                </ActionForm>
              )}
            </Card>
          )}
          <ConfirmForm
            action={removeChapter}
            fields={{ work: novel.id, chapter: chapter.id }}
            trigger={
              <>
                <Icon name="delete" />
                Hapus bab
              </>
            }
            title={`Hapus bab ${chapter.number}?`}
            confirm="Hapus bab"
          >
            Isi bab, semua versi terjemahannya, dan penanda pembaca di bab ini ikut terhapus. Tindakan ini tidak bisa dibatalkan.
          </ConfirmForm>
        </aside>
      </div>
      {state === 'antre' && <AutoRefresh />}
    </>
  );
}
