'use client';

import { useState } from 'react';
import { Icon } from '../ui/icon';
import { ActionForm, type FormAction } from './action-form';
import { fileSize } from './bits';

interface Page {
  id: number;
  hash: string;
  width: number;
  height: number;
  bytes: number;
}

/** Mengatur urutan halaman komik dan membuang halaman yang salah. Baru berlaku setelah disimpan. */
export function PageArranger({ chapterId, pages: saved, action }: { chapterId: number; pages: Page[]; action: FormAction }) {
  const [pages, setPages] = useState(saved);
  const move = (from: number, to: number) =>
    setPages((list) => {
      const next = [...list];
      const [page] = next.splice(from, 1);
      next.splice(to, 0, page!);
      return next;
    });
  const changed = pages.length !== saved.length || pages.some((p, i) => p.id !== saved[i]!.id);
  if (saved.length === 0) return <p className="text-muted">Belum ada halaman.</p>;
  return (
    <ActionForm action={action} label="Susunan halaman" className="flex flex-col items-start gap-4">
      <input type="hidden" name="chapter" value={chapterId} />
      <ol className="grid w-full grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
        {pages.map((page, i) => (
          <li key={page.id} className="flex min-w-0 flex-col gap-1">
            <input type="hidden" name="page" value={page.id} />
            <img
              src={`/media/${page.hash}/160`}
              alt={`Halaman ${i + 1}`}
              width={160}
              height={213}
              loading="lazy"
              className="aspect-[3/4] w-full rounded-xs border border-line bg-surface object-cover object-top"
            />
            <span className="text-body-sm tabular-nums text-muted">
              {i + 1} · {page.width}×{page.height} · {fileSize(page.bytes)}
            </span>
            <span className="flex items-center justify-between">
              <button type="button" aria-label={`Majukan halaman ${i + 1}`} disabled={i === 0} onClick={() => move(i, i - 1)} className="icon-btn">
                <Icon name="chevron_left" />
              </button>
              <button type="button" aria-label={`Buang halaman ${i + 1}`} onClick={() => setPages((list) => list.filter((p) => p.id !== page.id))} className="icon-btn hover:text-danger">
                <Icon name="delete" />
              </button>
              <button type="button" aria-label={`Mundurkan halaman ${i + 1}`} disabled={i === pages.length - 1} onClick={() => move(i, i + 1)} className="icon-btn">
                <Icon name="chevron_right" />
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!changed} className="btn">
          Simpan susunan
        </button>
        {changed && (
          <button type="button" onClick={() => setPages(saved)} className="btn-alt">
            Kembalikan
          </button>
        )}
      </div>
    </ActionForm>
  );
}
