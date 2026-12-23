import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="font-display text-5xl font-extrabold leading-none">Halaman tidak ditemukan</h1>
      <p className="mt-4">Alamatnya salah, atau novel dan babnya belum ada di rak.</p>
      <Link href="/" className="btn mt-6">
        Kembali ke rak buku
      </Link>
    </main>
  );
}
