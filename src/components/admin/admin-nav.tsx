'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  ['/admin', 'Ringkasan'],
  ['/admin/karya', 'Karya'],
  ['/admin/impor', 'Impor'],
  ['/admin/terjemahan', 'Terjemahan'],
  ['/admin/taksonomi', 'Genre dan orang'],
  ['/admin/sumber', 'Sumber'],
  ['/admin/pengguna', 'Pengguna'],
  ['/admin/ai', 'AI'],
] as const;

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Menu kelola" className="flex gap-x-6 overflow-x-auto border-b border-line [scrollbar-width:thin]">
      {ITEMS.map(([href, label]) => {
        const current = href === '/admin' ? path === href : path === href || path.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? 'page' : undefined}
            className="tap inline-flex shrink-0 items-center border-b-2 border-transparent pb-2 text-label-lg text-muted hover:text-ink aria-[current]:border-primary aria-[current]:text-ink"
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
