'use client';

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="font-display text-5xl font-extrabold leading-none">Halaman gagal dimuat</h1>
      <p className="mt-4">Ada masalah di server. Bacaan dan terjemahan yang sudah tersimpan tidak hilang.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn mt-6">
        Muat ulang
      </button>
    </main>
  );
}
