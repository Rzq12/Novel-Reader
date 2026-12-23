'use client';

import { useEffect, useState } from 'react';

export const MODEL_LIST_ID = 'daftar-model';

type State = { models: string[]; error: string | null } | null;

/** Saran nama model untuk kolom dengan `list={MODEL_LIST_ID}`. Nama lain tetap bisa diketik. */
export function ModelList({ reload }: { reload?: unknown }) {
  const [state, setState] = useState<State>(null);
  useEffect(() => {
    let active = true;
    // oxlint-disable-next-line react/set-state-in-effect -- daftar lama dikosongkan selagi yang baru diambil
    setState(null);
    fetch('/api/models')
      .then((res) => res.json() as Promise<State>)
      .catch(() => ({ models: [], error: 'Server tidak menjawab.' }))
      .then((next) => active && setState(next));
    return () => {
      active = false;
    };
  }, [reload]);
  return (
    <>
      <datalist id={MODEL_LIST_ID}>
        {state?.models.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
      <p role="status" className="text-muted">
        {state === null
          ? 'Memeriksa sambungan ke server AI.'
          : state.error
            ? `Daftar model belum bisa diambil. ${state.error}`
            : `Server AI tersambung, ${state.models.length} model tersedia.`}
      </p>
    </>
  );
}
