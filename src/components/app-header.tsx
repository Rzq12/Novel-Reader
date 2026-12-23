import Link from 'next/link';

const NAV = [
  { href: '/tambah', label: 'Tambah' },
  { href: '/pengaturan', label: 'Pengaturan' },
] as const;

/** Di rak buku nama aplikasi menjadi judul halaman, di halaman lain menjadi jalan pulang. */
export function AppHeader({ current, wide = false }: { current: '/' | '/tambah' | '/pengaturan' | null; wide?: boolean }) {
  const name = 'font-display text-3xl font-extrabold leading-none';
  return (
    <header className={`mx-auto flex ${wide ? 'max-w-6xl' : 'max-w-3xl'} items-center justify-between gap-4 px-4 py-2`}>
      {current === '/' ? (
        <h1 className={name}>Novel Saya</h1>
      ) : (
        <Link href="/" className={`${name} inline-flex min-h-11 items-center hover:underline`}>
          Novel Saya
        </Link>
      )}
      <nav aria-label="Menu utama" className="flex gap-4">
        {NAV.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={current === href ? 'page' : undefined} className="link aria-[current]:font-bold">
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
