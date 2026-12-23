'use client';

import { useState, type ChangeEvent } from 'react';
import type { Hue } from '@/lib/theme';
import { Cover } from '../ui/cover';
import { Icon } from '../ui/icon';
import { sendFile } from './upload';

/** Sampul diunggah saat dipilih. Yang ikut tersimpan di formulir hanya pengenal gambarnya. */
export function CoverPicker({ value, hue, error }: { value: string; hue: Hue; error?: string }) {
  const [cover, setCover] = useState(value);
  const [state, setState] = useState<{ busy: boolean; problem: string | null }>({ busy: false, problem: null });
  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setState({ busy: true, problem: null });
    try {
      const { hash } = await sendFile<{ hash: string }>(`/api/admin/unggah/sampul?nama=${encodeURIComponent(file.name)}`, file);
      setCover(hash);
      setState({ busy: false, problem: null });
    } catch (e) {
      setState({ busy: false, problem: (e as Error).message });
    }
    input.value = '';
  };
  return (
    <div className="flex w-40 flex-col gap-2">
      <span className="text-label">Sampul</span>
      <input type="hidden" name="cover" value={cover} />
      <Cover hue={hue} cover={cover || null} alt="Pratinjau sampul" sizes="160px" eager />
      <label className={`btn-alt relative cursor-pointer px-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${state.busy ? 'text-muted' : ''}`}>
        <Icon name="upload" />
        {state.busy ? 'Mengunggah...' : cover ? 'Ganti' : 'Unggah'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" disabled={state.busy} onChange={(e) => void pick(e)} aria-label="Unggah sampul" className="sr-only" />
      </label>
      {cover && (
        <button type="button" onClick={() => setCover('')} className="link justify-center">
          Pakai sampul bawaan
        </button>
      )}
      <p role="alert" className="text-body-sm font-semibold text-danger empty:hidden">
        {state.problem ?? error}
      </p>
    </div>
  );
}
