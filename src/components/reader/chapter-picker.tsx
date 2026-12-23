'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { chapterHref, chaptersHref } from '@/lib/labels';
import type { ChapterOption } from '@/lib/novels';
import type { ChapterPage } from '@/lib/reading-page';
import { Dialog } from '../ui/dialog';
import { request } from './request';

type Loaded = ChapterOption[] | 'gagal' | null;

/** Tombol yang membuka daftar bab. Daftarnya baru diambil saat pertama dibuka. */
export function ChapterPicker({ page, className, children }: { page: ChapterPage; className: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef<HTMLAnchorElement>(null);
  const [chapters, setChapters] = useState<Loaded>(null);
  const [q, setQ] = useState('');
  const work = { kind: page.kind, id: page.novelId };

  const load = () => {
    setChapters(null);
    request<{ chapters: ChapterOption[] }>(`/api/works/${page.novelId}/chapters`, undefined, 'GET')
      .then((r) => setChapters(r.chapters))
      .catch(() => setChapters('gagal'));
  };
  const open = () => {
    dialog.current?.showModal();
    if (!Array.isArray(chapters)) load();
    else current.current?.scrollIntoView({ block: 'center' });
  };
  useEffect(() => {
    if (Array.isArray(chapters)) current.current?.scrollIntoView({ block: 'center' });
  }, [chapters]);

  const wanted = q.trim().toLowerCase();
  const shown = Array.isArray(chapters)
    ? chapters.filter((c) => !wanted || String(c.number).startsWith(wanted) || c.title.toLowerCase().includes(wanted))
    : [];
  return (
    <>
      <button type="button" aria-label="Daftar bab" onClick={open} className={className}>
        {children}
      </button>
      <Dialog ref={dialog} title="Daftar Bab">
        <div className="flex flex-col gap-4">
          <input
            type="search"
            aria-label="Cari nomor atau judul bab"
            placeholder="Cari nomor atau judul bab"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="field"
          />
          {chapters === null && <p className="text-muted">Memuat daftar bab...</p>}
          {chapters === 'gagal' && (
            <p className="flex flex-wrap items-center gap-x-4">
              Daftar bab gagal dimuat.
              <button type="button" onClick={load} className="link">
                Coba lagi
              </button>
            </p>
          )}
          {Array.isArray(chapters) && shown.length === 0 && <p className="text-muted">Tidak ada bab yang cocok.</p>}
          {shown.length > 0 && (
            <ol className="divide-y divide-line border-y border-line">
              {shown.map(({ number, title }) => {
                const here = number === page.number;
                return (
                  <li key={number} className="[contain-intrinsic-size:auto_46px] [content-visibility:auto]">
                    <Link
                      ref={here ? current : undefined}
                      href={chapterHref(work, number)}
                      prefetch={false}
                      onClick={() => dialog.current?.close()}
                      aria-current={here ? 'page' : undefined}
                      className="tap flex items-baseline gap-4 px-2 py-3 text-body hover:bg-surface aria-[current]:bg-soft aria-[current]:font-semibold aria-[current]:text-on-soft"
                    >
                      <span className="min-w-8 shrink-0 tabular-nums text-muted">{number}</span>
                      <span className="min-w-0 break-words">{title}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
          <Link href={chaptersHref(work)} className="link self-start">
            Buka daftar isi lengkap
          </Link>
        </div>
      </Dialog>
    </>
  );
}
