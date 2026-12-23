import Link from 'next/link';
import { Icon } from '@/components/ui/icon';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-4 px-6 py-16">
      <Icon name="menu_book" size={40} className="text-muted" />
      <h1 className="font-display text-display-sm lg:text-display-lg">Halaman tidak ditemukan</h1>
      <p className="text-muted">Alamatnya salah, atau karya dan babnya belum diterbitkan.</p>
      <Link href="/" className="btn mt-2">
        Kembali ke Pustaka
      </Link>
    </main>
  );
}
