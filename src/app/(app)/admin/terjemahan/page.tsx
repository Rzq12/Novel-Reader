import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/components/admin/action-form';
import { Empty, PageHeader } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { clock, count } from '@/lib/labels';
import { listReviews } from '@/lib/translations';
import { approveClean } from '../karya/actions';
import { approveVersion } from './actions';

export const metadata: Metadata = { title: 'Tinjau terjemahan' };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ karya?: string }> }) {
  await requireAdmin();
  const novelId = Number((await searchParams).karya) || undefined;
  const reviews = listReviews(getDb(), { novelId, limit: 200 });
  const works = Map.groupBy(reviews, (r) => r.novelId);
  return (
    <>
      <PageHeader eyebrow="Pembaca hanya melihat versi yang disetujui" title="Tinjau Terjemahan">
        {novelId && (
          <Link href="/admin/terjemahan" className="chip">
            Tampilkan semua karya
          </Link>
        )}
      </PageHeader>
      {reviews.length === 0 ? (
        <Empty icon="translate" title="Tidak ada yang menunggu tinjauan">
          Terjemahan baru dari AI atau suntingan sendiri akan muncul di sini sebelum tampil ke pembaca.
        </Empty>
      ) : (
        [...works].map(([id, items]) => (
          <section key={id} aria-labelledby={`karya-${id}`} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-2">
              <h2 id={`karya-${id}`} className="min-w-0 break-words font-display text-headline-md">
                {items[0]!.novelTitle} <span className="text-muted">({count(items.length)})</span>
              </h2>
              <ActionForm action={approveClean}>
                <input type="hidden" name="id" value={id} />
                <button type="submit" className="btn-alt">
                  Terbitkan yang tanpa peringatan
                </button>
              </ActionForm>
            </div>
            <ul className="divide-y divide-line">
              {items.map((r) => (
                <li key={r.id} className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-col gap-1">
                    <Link href={`/admin/karya/${r.novelId}/bab/${r.chapterId}`} className="break-words text-title hover:text-primary">
                      Bab {r.number} · {r.title}
                    </Link>
                    <span className="text-body-sm tabular-nums text-muted">
                      Versi {r.version} · {r.provider === 'manual' ? 'suntingan manusia' : (r.model ?? r.provider)} · {r.quality.translated} dari{' '}
                      {r.quality.source} paragraf · {clock(r.createdAt)}
                    </span>
                    {r.quality.warnings.length > 0 && <span className="text-body-sm font-semibold text-danger">{r.quality.warnings.join(' ')}</span>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link href={`/admin/karya/${r.novelId}/bab/${r.chapterId}`} className="btn-alt">
                      Bandingkan
                    </Link>
                    <ActionForm action={approveVersion}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" aria-label={`Setujui bab ${r.number} ${r.novelTitle}`} className="btn">
                        Setujui
                      </button>
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
