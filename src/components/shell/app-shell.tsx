import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Hue } from '@/lib/theme';
import { Icon } from '../ui/icon';
import { BottomNav, SideNav } from './nav';

function Logo({ size }: { size: number }) {
  return (
    <Link href="/" className="tap flex items-center gap-2 text-ink">
      <Icon name="menu_book" size={size} className="text-primary" />
      <span className="font-display text-headline-md tracking-tight">NOVEL READER</span>
    </Link>
  );
}

/** Bingkai semua halaman kecuali halaman baca: menu samping di layar lebar, bilah atas dan bawah di layar kecil. */
export function AppShell({ name, summary, admin, children }: { name: string; summary: string; admin: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#isi" className="sr-only z-30 bg-elevated px-4 py-3 focus:not-sr-only focus:absolute">
        Lewati ke isi
      </a>
      <aside className="hidden w-60 shrink-0 border-r border-line bg-surface lg:block">
        <div className="sticky top-0 flex h-dvh flex-col justify-between overflow-y-auto p-6">
          <div className="flex flex-col gap-8">
            <Logo size={22} />
            <SideNav admin={admin} />
          </div>
          <div className="mt-8 flex flex-col gap-1 border-t border-line pt-6">
            <span className="truncate text-label-lg text-ink">{name}</span>
            <span className="text-body-sm tabular-nums text-muted">{summary}</span>
          </div>
        </div>
      </aside>
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-[11px] sm:px-6 lg:hidden">
        <Logo size={20} />
        <div className="flex items-center gap-1">
          {admin && (
            <Link href="/admin" aria-label="Kelola" className="icon-btn text-ink">
              <Icon name="shield_person" size={20} />
            </Link>
          )}
          <Link href="/cari" aria-label="Cari" className="icon-btn text-ink">
            <Icon name="search" size={20} />
          </Link>
          <Link href="/pengaturan" aria-label="Pengaturan" className="icon-btn text-ink">
            <Icon name="tune" size={20} />
          </Link>
        </div>
      </header>
      <main id="isi" className="min-w-0 flex-1 pb-24 lg:pb-0">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}

const WIDTHS = { lebar: 'max-w-6xl', sedang: 'max-w-5xl', sempit: 'max-w-4xl' };

export function PageBody({ width = 'lebar', hue, children }: { width?: keyof typeof WIDTHS; hue?: Hue; children: ReactNode }) {
  return (
    <div data-hue={hue} className={`mx-auto flex w-full flex-col gap-8 px-4 py-6 sm:px-6 lg:gap-12 lg:px-12 lg:py-12 ${WIDTHS[width]}`}>
      {children}
    </div>
  );
}
