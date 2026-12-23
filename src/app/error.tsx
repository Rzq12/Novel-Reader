'use client';

import { Icon } from '@/components/ui/icon';

export default function ErrorPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-4 px-6 py-16">
      <Icon name="error" size={40} className="text-muted" />
      <h1 className="font-display text-display-sm lg:text-display-lg">Halaman gagal dimuat</h1>
      <p className="text-muted">Ada masalah di server. Bacaan dan terjemahan yang sudah tersimpan tidak hilang.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn mt-2">
        Muat ulang
      </button>
    </main>
  );
}
