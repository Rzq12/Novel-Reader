'use client';

import { startTransition, useActionState, type FormEvent } from 'react';
import { MODEL_LIST_ID, ModelList } from '@/components/model-list';
import { submitTest } from './actions';

export function TestForm({ chapters, models }: { chapters: { id: number; label: string }[]; models: string[] }) {
  const [error, action, pending] = useActionState(submitTest, null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  };
  return (
    <form onSubmit={submit} aria-label="Uji model" className="flex max-w-xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="chapter" className="text-label">
          Bab yang dipakai
        </label>
        <select id="chapter" name="chapter" className="field">
          {chapters.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <ModelList />
      {[1, 2, 3].map((n) => (
        <div key={n} className="flex flex-col gap-1">
          <label htmlFor={`model-${n}`} className="text-label">
            Model {n}
            {n > 1 && ' (boleh kosong)'}
          </label>
          <input id={`model-${n}`} name="model" type="text" list={MODEL_LIST_ID} autoComplete="off" defaultValue={models[n - 1]} className="field" />
        </div>
      ))}
      <p role="alert" className="min-h-6 font-semibold text-danger">
        {error}
      </p>
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? 'Memulai...' : 'Mulai bandingkan'}
      </button>
    </form>
  );
}
