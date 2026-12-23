import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ComicReader } from '@/components/reader/comic-reader';
import { Reader } from '@/components/reader/reader';
import { Panel } from '@/components/ui/bits';
import { requireSession } from '@/lib/auth/guard';
import type { SessionUser } from '@/lib/auth/users';
import { getDb } from '@/lib/db/client';
import { chapterHref } from '@/lib/labels';
import { currentPrefs } from '@/lib/prefs-store';
import { getChapterPage, type ChapterPage } from '@/lib/reading-page';
import { approveTranslation } from '../../../../../(app)/admin/terjemahan/actions';

interface Props {
  params: Promise<{ jenis: string; id: string; number: string }>;
}

async function load(user: SessionUser, { params }: Props) {
  const { jenis, id, number } = await params;
  const page = getChapterPage(getDb(), user, Number(id), Number(number), new Date());
  return { jenis, page };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const user = await requireSession();
  const { page } = await load(user, props);
  return { title: page ? `Bab ${page.number}, ${page.novelTitle}` : 'Bab tidak ditemukan' };
}

export default async function ReadingPage(props: Props) {
  const user = await requireSession();
  const { jenis, page } = await load(user, props);
  if (!page || (jenis !== 'novel' && jenis !== 'komik')) notFound();
  if (page.kind !== jenis) redirect(chapterHref({ kind: page.kind, id: page.novelId }, page.number));
  const prefs = await currentPrefs();
  const banner = page.review || page.draft ? <AdminNotes page={page} /> : undefined;
  return page.kind === 'komik' ? (
    <ComicReader key={page.chapterId} page={page} prefs={prefs} banner={banner} />
  ) : (
    <Reader key={page.chapterId} page={page} prefs={prefs} banner={banner} />
  );
}

/** Hanya sampai ke admin: pembaca tidak menerima draf maupun tinjauan. */
function AdminNotes({ page: { review, draft, novelId, chapterId } }: { page: ChapterPage }) {
  const manage = `/admin/karya/${novelId}/bab/${chapterId}`;
  return (
    <div className="flex flex-col gap-2">
      {draft && (
        <Panel
          action={
            <Link href={manage} className="link">
              Kelola bab
            </Link>
          }
        >
          Bab ini masih draf. Pembaca belum bisa membukanya.
        </Panel>
      )}
      {review && (
        <Panel
          action={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href={manage} className="link">
                Tinjau
              </Link>
              {review.allowed && (
                <form action={approveTranslation}>
                  <input type="hidden" name="id" value={review.id} />
                  <button type="submit" className="btn px-4">
                    Setujui dan terbitkan
                  </button>
                </form>
              )}
            </span>
          }
        >
          Terjemahan versi {review.version} menunggu tinjauan.{' '}
          {review.allowed ? 'Pembaca belum melihatnya.' : 'Belum bisa diterbitkan karena izin menerjemahkannya belum dicatat.'}
        </Panel>
      )}
    </div>
  );
}
