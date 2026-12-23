import Link from 'next/link';
import { AppHeader } from '@/components/app-header';
import { AutoRefresh } from '@/components/auto-refresh';
import { Notices } from '@/components/notices';
import { Shelf } from '@/components/shelf';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { listShelf } from '@/lib/novels';

export default async function ShelfPage() {
  await requireSession();
  const items = listShelf(getDb());
  return (
    <>
      <AppHeader current="/" />
      <main className="pb-16 pt-4">
        <Notices />
        {items.length > 0 ? (
          <Shelf items={items} />
        ) : (
          <div className="mx-auto max-w-3xl px-4 pt-10">
            <p className="max-w-prose text-xl">Belum ada novel. Tempel tautan dari HangulPlanet untuk mulai.</p>
            <Link href="/tambah" className="btn mt-6">
              Tambah novel
            </Link>
          </div>
        )}
        {items.some((item) => item.loading) && <AutoRefresh />}
      </main>
    </>
  );
}
