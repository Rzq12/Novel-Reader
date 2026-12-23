'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '../ui/icon';

interface Item {
  href: string;
  label: string;
  icon: IconName;
  /** Bentuk terisi untuk halaman yang sedang dibuka di menu bawah. */
  filled?: IconName;
}

const ITEMS: Item[] = [
  { href: '/', label: 'Pustaka', icon: 'local_library', filled: 'local_library-fill' },
  { href: '/jelajah', label: 'Jelajah', icon: 'explore', filled: 'explore-fill' },
  { href: '/cari', label: 'Cari', icon: 'search' },
  { href: '/penanda', label: 'Penanda', icon: 'bookmarks', filled: 'bookmarks-fill' },
  { href: '/riwayat', label: 'Riwayat', icon: 'history', filled: 'history-fill' },
  { href: '/pengaturan', label: 'Pengaturan', icon: 'tune' },
];
const ADMIN: Item = { href: '/admin', label: 'Kelola', icon: 'shield_person' };

/** Halaman karya dan babnya termasuk Pustaka. */
const isCurrent = (path: string, href: string): boolean =>
  href === '/' ? /^\/($|novel\/|komik\/)/.test(path) : path === href || path.startsWith(`${href}/`);

export function SideNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu utama">
      <ul className="flex flex-col gap-1">
        {[...ITEMS, ...(admin ? [ADMIN] : [])].map(({ href, label, icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isCurrent(path, href) ? 'page' : undefined}
              className="tap group flex items-center gap-2 rounded-sm px-4 py-2 text-body text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-ink aria-[current]:border aria-[current]:border-line aria-[current]:bg-elevated aria-[current]:font-semibold aria-[current]:text-ink"
            >
              <Icon name={icon} className="group-aria-[current]:text-primary" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Menu bawah"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 border-t border-line bg-surface px-4 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 lg:hidden"
    >
      {ITEMS.map(({ href, label, icon, filled }) => {
        if (!filled) return null;
        const current = isCurrent(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? 'page' : undefined}
            className="tap flex flex-col items-center justify-center gap-1 text-label-sm text-muted aria-[current]:text-primary"
          >
            <Icon name={current ? filled : icon} size={20} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
