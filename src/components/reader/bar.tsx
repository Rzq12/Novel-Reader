'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { chapterHref, workHref } from '@/lib/labels';
import type { Prefs } from '@/lib/prefs';
import type { ChapterPage } from '@/lib/reading-page';
import { Dialog } from '../ui/dialog';
import { Icon } from '../ui/icon';
import { ChapterPicker } from './chapter-picker';
import { request } from './request';
import { SettingsPanel } from './settings-panel';

interface Props {
  page: ChapterPage;
  title: string;
  prefs: Prefs;
  update: (patch: Partial<Prefs>) => void;
  /** Paragraf atau halaman yang sedang dibaca, untuk disimpan bersama penanda. */
  place: () => number;
  /** Kemajuan 0 sampai 1. Kalau kosong, dihitung dari posisi gulir. */
  progress?: number;
  hidden?: boolean;
  children?: ReactNode;
}

/** Bilah atas halaman baca, sama untuk novel dan komik. */
export function ReaderBar({ page, title, prefs, update, place, progress, hidden = false, children }: Props) {
  const settings = useRef<HTMLDialogElement>(null);
  const toggleTheme = () => {
    const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    update({ theme: dark ? 'light' : 'dark' });
  };
  return (
    <header
      data-bar
      className={`sticky top-0 z-20 border-b border-line bg-bg transition-transform duration-150 ${hidden ? '-translate-y-full focus-within:translate-y-0' : ''}`}
    >
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-2 py-1 sm:min-h-[72px] sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-1 max-sm:flex-1 sm:gap-4">
          <Link href={workHref({ kind: page.kind, id: page.novelId })} aria-label={`Kembali ke ${page.novelTitle}`} className="icon-btn">
            <Icon name="arrow_back" size={20} />
          </Link>
          <p className="flex min-w-0 items-baseline gap-2 max-sm:flex-1 max-sm:justify-center">
            <span className="hidden truncate text-title sm:inline">{page.novelTitle}</span>
            <span className="truncate text-label-lg sm:hidden">
              Bab {page.number} · {title}
            </span>
            <span aria-hidden="true" className="hidden text-muted sm:inline">
              ·
            </span>
            <span className="hidden shrink-0 text-body-sm tabular-nums text-muted sm:inline">
              Bab {page.position} dari {page.total}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center sm:gap-1">
          {children}
          <ChapterPicker page={page} className="icon-btn max-sm:hidden">
            <Icon name="toc" size={20} />
          </ChapterPicker>
          <MarkButton key={page.chapterId} page={page} place={place} />
          <button type="button" aria-label="Ganti tema terang atau gelap" onClick={toggleTheme} className="icon-btn max-sm:hidden">
            <Icon name="dark_mode" size={20} className="dark:hidden" />
            <Icon name="light_mode" size={20} className="hidden dark:block" />
          </button>
          <button type="button" aria-label="Pengaturan baca" onClick={() => settings.current?.showModal()} className="icon-btn">
            <Icon name="tune" size={20} />
          </button>
        </div>
      </div>
      {prefs.hairline && <Hairline progress={progress} />}
      <Dialog ref={settings} title="Pengaturan Baca">
        <SettingsPanel prefs={prefs} update={update} kind={page.kind} />
        <Link href="/pengaturan/bacaan" className="link mt-6">
          Buka halaman pengaturan bacaan
        </Link>
      </Dialog>
    </header>
  );
}

function MarkButton({ page, place }: { page: ChapterPage; place: () => number }) {
  const [marked, setMarked] = useState(page.marked);
  const [failed, setFailed] = useState(false);
  const toggle = async () => {
    const next = !marked;
    setMarked(next);
    setFailed(false);
    try {
      await request(`/api/chapters/${page.chapterId}/mark`, { marked: next, paragraph: place() });
    } catch {
      setMarked(!next);
      setFailed(true);
    }
  };
  return (
    <>
      <button type="button" aria-label="Tandai bab ini" aria-pressed={marked} onClick={() => void toggle()} className="icon-btn aria-pressed:text-hue">
        <Icon name={marked ? 'bookmark-fill' : 'bookmark'} size={20} />
      </button>
      <span role="status" className="sr-only">
        {failed ? 'Penanda gagal disimpan.' : ''}
      </span>
    </>
  );
}

function Hairline({ progress }: { progress?: number }) {
  const line = useRef<HTMLDivElement>(null);
  const follow = progress === undefined;
  useEffect(() => {
    if (!follow) return;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      const done = room > 0 ? Math.min(1, Math.max(0, window.scrollY / room)) : 0;
      if (line.current) line.current.style.transform = `scaleX(${done})`;
    };
    const queue = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [follow]);
  return (
    <div aria-hidden="true" className="h-0.5 w-full overflow-hidden bg-surface">
      <div ref={line} className="h-full origin-left bg-hue" style={{ transform: `scaleX(${progress ?? 0})` }} />
    </div>
  );
}

/** Pindah bab di akhir bacaan. */
export function ChapterEnd({ page, note }: { page: ChapterPage; note: string }) {
  const work = { kind: page.kind, id: page.novelId };
  const { prev, next, prevTitle, nextTitle } = page;
  const card = 'flex min-w-0 flex-col gap-1 rounded-sm p-4';
  return (
    <footer className="flex flex-col gap-6 border-t border-outline pt-8 font-ui">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-body-sm tabular-nums text-muted">
        <span>
          Bab {page.position} dari {page.total} · {Math.round((page.position / page.total) * 100)}% dari keseluruhan
        </span>
        <span>{note}</span>
      </div>
      {next === null && <p className="text-body text-muted">Ini bab terakhir yang tersedia.</p>}
      <nav aria-label="Pindah bab" className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:grid-cols-2 sm:gap-4">
        {prev === null ? (
          <Link href={workHref(work)} className={`${card} border border-outline bg-elevated hover:bg-surface max-sm:justify-center max-sm:text-center`}>
            <span className="text-label-sm uppercase text-muted max-sm:hidden">Awal cerita</span>
            <span className="text-title">Halaman karya</span>
          </Link>
        ) : (
          <Link
            href={chapterHref(work, prev)}
            aria-label={`Bab ${prev}`}
            className={`${card} border border-outline bg-elevated hover:bg-surface max-sm:justify-center max-sm:text-center`}
          >
            <span className="text-label-sm uppercase text-muted max-sm:text-label-lg max-sm:normal-case max-sm:text-ink">
              <span className="max-sm:hidden">Bab </span>
              <span className="max-sm:capitalize">sebelumnya</span>
            </span>
            <span className="break-words text-title max-sm:hidden">
              {prev} · {prevTitle}
            </span>
          </Link>
        )}
        <ChapterPicker page={page} className="icon-btn border border-outline bg-elevated px-4 text-ink sm:hidden">
          <Icon name="toc" size={20} />
        </ChapterPicker>
        {next === null ? (
          <Link href={workHref(work)} className={`${card} items-end border border-outline bg-elevated text-right hover:bg-surface max-sm:items-center max-sm:justify-center max-sm:text-center`}>
            <span className="text-label-sm uppercase text-muted max-sm:hidden">Selesai</span>
            <span className="text-title">Halaman karya</span>
          </Link>
        ) : (
          <Link
            href={chapterHref(work, next)}
            aria-label={`Bab ${next}`}
            className={`${card} items-end bg-hue text-right text-on-hue transition-opacity hover:opacity-95 max-sm:items-center max-sm:justify-center max-sm:text-center`}
          >
            <span className="text-label-sm uppercase max-sm:text-label-lg max-sm:normal-case">
              <span className="max-sm:hidden">Bab </span>
              <span className="max-sm:capitalize">berikutnya</span>
            </span>
            <span className="break-words text-title max-sm:hidden">
              {next} · {nextTitle}
            </span>
          </Link>
        )}
      </nav>
    </footer>
  );
}
