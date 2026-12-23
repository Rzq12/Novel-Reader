'use client';

import { useActionState } from 'react';
import { submitNovel } from './actions';

export function AddForm() {
  const [state, action, pending] = useActionState(submitNovel, null);
  return (
    <form action={action} noValidate className="mt-8 flex max-w-xl flex-col gap-2">
      <label htmlFor="url" className="font-semibold">
        Tautan novel di HangulPlanet
      </label>
      <input
        id="url"
        name="url"
        type="url"
        inputMode="url"
        autoComplete="off"
        required
        defaultValue={state?.url}
        aria-describedby="url-help url-error"
        aria-invalid={state?.error ? true : undefined}
        className="field"
      />
      <p id="url-help" className="text-muted">
        Tautan halaman novel atau salah satu babnya. Hanya bab gratis yang diambil.
      </p>
      <p id="url-error" role="alert" className="min-h-6 font-semibold">
        {state?.error}
      </p>
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? 'Menambahkan...' : 'Ambil novel'}
      </button>
    </form>
  );
}
