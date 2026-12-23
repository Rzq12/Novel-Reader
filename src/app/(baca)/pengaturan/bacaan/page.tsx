import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { requireSession } from '@/lib/auth/guard';
import { listLibrary } from '@/lib/catalog';
import { getDb } from '@/lib/db/client';
import { chapterHref } from '@/lib/labels';
import { currentPrefs } from '@/lib/prefs-store';
import { Preview } from './preview';

export const metadata: Metadata = { title: 'Pengaturan bacaan' };

export default async function ReadingSettingsPage() {
  const user = await requireSession();
  const last = listLibrary(getDb(), user).find((w) => w.started && w.current);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-bg">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2 sm:px-6 sm:py-4">
          <Link
            href={last ? chapterHref(last, last.current!.number) : '/pengaturan'}
            className="tap inline-flex min-w-0 items-center gap-1 text-label-lg text-muted hover:text-ink"
          >
            <Icon name="arrow_back" />
            {last ? `Kembali ke Bab ${last.current!.number}` : 'Kembali ke Pengaturan'}
          </Link>
          <Link href="/pengaturan" className="link uppercase">
            Semua pengaturan
          </Link>
        </div>
      </header>
      <Preview prefs={await currentPrefs()} hue={last?.hue ?? 'lumut'} />
    </div>
  );
}
