'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import type { Kind } from '@/lib/db/schema';
import { Icon } from '../ui/icon';
import { percent } from './bits';
import { byName, sendFile } from './upload';

interface Item {
  name: string;
  data: Blob;
}
interface Progress {
  done: number;
  total: number;
  failures: { item: Item; message: string }[];
  ended: boolean;
}

const IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;
const TEXT = /\.(txt|md)$/i;
const ARCHIVE = /\.(zip|cbz)$/i;
const MAX_ARCHIVE = 500 * 1024 * 1024;

/** Isi arsip dibuka di peramban, jadi server hanya menerima satu berkas biasa per permintaan. */
async function unpack(file: File, wanted: RegExp): Promise<Item[]> {
  if (!ARCHIVE.test(file.name)) return wanted.test(file.name) ? [{ name: file.name, data: file }] : [];
  if (file.size > MAX_ARCHIVE) throw new Error(`${file.name} lebih besar dari 500 MB.`);
  const { unzip } = await import('fflate');
  const data = new Uint8Array(await file.arrayBuffer());
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    unzip(data, { filter: (e) => wanted.test(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name) }, (error, files) =>
      error ? reject(new Error(`${file.name} tidak bisa dibuka sebagai ZIP.`)) : resolve(files),
    ),
  );
  return Object.entries(entries)
    .sort(([a], [b]) => byName(a, b))
    .map(([name, bytes]) => ({ name: name.replace(/^.*\//, ''), data: new Blob([bytes as BlobPart]) }));
}

/** Mengunggah naskah novel (satu berkas per bab) atau halaman komik (satu bab per unggahan). */
export function Uploader({ novelId, kind, chapter, nextNumber }: { novelId: number; kind: Kind; chapter?: number; nextNumber: number }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const comic = kind === 'komik';
  const busy = progress !== null && !progress.ended;

  const upload = async (items: Item[], target: { number?: number; title?: string }) => {
    const { id } = await sendFile<{ id: number }>(
      '/api/admin/unggah',
      new Blob([JSON.stringify({ novelId, total: items.length, ...target })]),
    );
    const state: Progress = { done: 0, total: items.length, failures: [], ended: false };
    setProgress({ ...state });
    // Satu per satu, supaya urutan halaman terjaga dan server tidak kewalahan mengolah gambar.
    for (const item of items) {
      try {
        await sendFile(`/api/admin/unggah/${id}?nama=${encodeURIComponent(item.name)}`, item.data);
      } catch (e) {
        state.failures.push({ item, message: (e as Error).message });
      }
      state.done++;
      setProgress({ ...state });
    }
    state.ended = true;
    setProgress({ ...state });
    router.refresh();
  };

  const target = (values: FormData) =>
    comic ? { number: chapter ?? Number(values.get('number')), title: String(values.get('title') ?? '') } : {};

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setProblem(null);
    setProgress(null);
    try {
      const files = values.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
      files.sort((a, b) => byName(a.name, b.name));
      const items: Item[] = [];
      for (const file of files) items.push(...(await unpack(file, comic ? IMAGE : TEXT)));
      if (items.length === 0) throw new Error(comic ? 'Pilih gambar atau arsip ZIP berisi gambar.' : 'Pilih berkas .txt atau .md.');
      await upload(items, target(values));
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  const retry = async () => {
    const failed = progress!.failures.map((f) => f.item);
    try {
      await upload(failed, target(new FormData(form.current!)));
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  return (
    <form ref={form} onSubmit={(e) => void submit(e)} aria-label={comic ? 'Unggah halaman komik' : 'Unggah naskah'} className="flex flex-col gap-4">
      {comic && chapter === undefined && (
        <div className="grid grid-cols-[6rem_1fr] gap-4">
          <label className="flex flex-col gap-1 text-label">
            Nomor bab
            <input name="number" type="number" min={0} required defaultValue={nextNumber} key={nextNumber} className="field" />
          </label>
          <label className="flex flex-col gap-1 text-label">
            Judul bab (boleh kosong)
            <input name="title" maxLength={300} className="field" />
          </label>
        </div>
      )}
      <label className="flex flex-col gap-1 text-label">
        {comic ? 'Gambar, ZIP, atau CBZ' : 'Berkas .txt atau .md, satu per bab'}
        <input
          name="files"
          type="file"
          multiple
          required
          accept={comic ? '.jpg,.jpeg,.png,.webp,.gif,.avif,.zip,.cbz' : '.txt,.md,.zip'}
          className="field file:mr-4 file:rounded-sm file:border-0 file:bg-surface file:px-3 file:py-1 file:text-label file:text-ink"
        />
      </label>
      <p className="text-body-sm text-muted">
        {comic
          ? 'Halaman diurutkan menurut nama berkas. Maksimal 20 MB per gambar. Bab baru tersimpan sebagai draf.'
          : 'Nomor bab dibaca dari nama berkas, misalnya “012 - Judul.txt”. Bab baru tersimpan sebagai draf.'}
      </p>
      <button type="submit" disabled={busy} className="btn self-start">
        <Icon name="upload" />
        {busy ? 'Mengunggah...' : 'Unggah'}
      </button>
      {progress && (
        <div role="status" className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label="Kemajuan unggahan"
            aria-valuenow={percent(progress.done, progress.total)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 w-full overflow-hidden rounded-full bg-surface"
          >
            <div className="h-full bg-primary transition-[width]" style={{ width: `${percent(progress.done, progress.total)}%` }} />
          </div>
          <p className="text-body tabular-nums">
            {progress.done} dari {progress.total} berkas
            {progress.ended && (progress.failures.length > 0 ? `, ${progress.failures.length} gagal.` : ', semuanya tersimpan.')}
          </p>
        </div>
      )}
      {progress && progress.failures.length > 0 && (
        <div className="flex flex-col items-start gap-2 text-body-sm">
          <ul className="flex max-h-40 w-full flex-col gap-1 overflow-y-auto">
            {progress.failures.map(({ item, message }) => (
              <li key={item.name} className="break-words">
                <strong className="font-semibold">{item.name}</strong>: {message}
              </li>
            ))}
          </ul>
          {progress.ended && (
            <button type="button" onClick={() => void retry()} className="btn-alt">
              <Icon name="refresh" />
              Ulangi yang gagal
            </button>
          )}
        </div>
      )}
      <p role="alert" className="font-semibold text-danger empty:hidden">
        {problem}
      </p>
    </form>
  );
}
