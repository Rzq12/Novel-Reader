'use client';

import Link from 'next/link';
import { startTransition, useActionState, type FormEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import type { Submitted } from '@/lib/imports';
import { submitLinks } from './actions';

/** Hasil tiap tautan ditampilkan terpisah, supaya yang ganda dan yang ditolak tidak hilang begitu saja. */
export function SubmitLinks({ max }: { max: number }) {
  const [results, action, pending] = useActionState(submitLinks, null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  };
  return (
    <form action={action} onSubmit={submit} className="flex flex-col items-start gap-4">
      <label className="flex w-full flex-col gap-1 text-label">
        Tautan novel di HangulPlanet
        <textarea
          name="links"
          rows={4}
          required
          placeholder={'https://hangulplanet.com/novel/...'}
          aria-describedby="tautan-ket"
          className="field break-all"
        />
      </label>
      <p id="tautan-ket" className="text-body-sm text-muted">
        Satu tautan per baris, maksimal {max}. Tautan salah satu babnya juga bisa dipakai.
      </p>
      <button type="submit" disabled={pending} className="btn">
        <Icon name="download" />
        {pending ? 'Memeriksa...' : 'Masukkan ke antrean'}
      </button>
      <ul role="status" className="flex w-full flex-col gap-2 text-body-sm empty:hidden">
        {results?.map((r: Submitted) => (
          <li key={r.link} className="break-words">
            <span className="block break-all text-muted">{r.link}</span>
            <strong className={`font-semibold ${r.outcome === 'ditolak' ? 'text-danger' : ''}`}>{r.message}</strong>{' '}
            {r.novelId ? (
              <Link href={`/admin/karya/${r.novelId}`} className="link">
                Buka karya
              </Link>
            ) : (
              r.importId && (
                <Link href={`/admin/impor/${r.importId}`} className="link">
                  Lihat impor
                </Link>
              )
            )}
          </li>
        ))}
      </ul>
    </form>
  );
}
