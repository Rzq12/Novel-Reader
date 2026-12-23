'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { chapterHref } from '@/lib/labels';
import type { Prefs } from '@/lib/prefs';
import type { ChapterPage, ComicPage } from '@/lib/reading-page';
import { Icon } from '../ui/icon';
import { usePrefs } from '../use-prefs';
import { ChapterEnd, ReaderBar } from './bar';
import { ChapterStatus } from './chapter-status';
import { currentPlace, linkedPlace } from './position';
import { sendProgress } from './request';
import { useChapterState } from './use-chapter-state';
import { useArrowKeys } from './use-keys';
import { useProgress } from './use-progress';

const COLUMN = 800;
const SOURCES = [640, 960, 1600];
/** Gambar dimuat dua layar sebelum terlihat, dan dilepas lagi setelah sejauh itu terlewat. */
const NEARBY = '200% 0px';
const SETTLE = 800;

export function ComicReader({ page, prefs: initialPrefs, banner }: { page: ChapterPage; prefs: Prefs; banner?: ReactNode }) {
  const router = useRouter();
  const [prefs, update] = usePrefs(initialPrefs);
  const { status, offline, retry } = useChapterState(page);
  const { pages, prev, next } = page;
  const paged = prefs.comicMode === 'halaman' && pages.length > 0;
  const start = Math.min(prefs.restore ? page.paragraph : 0, Math.max(0, pages.length - 1));
  const [index, setIndex] = useState(start);
  const title = page.titleId ?? page.titleSrc;
  const { full, supported, toggle } = useFullscreen();
  const [bare, setBare] = useState(false);

  // Tautan penanda bisa menunjuk halaman tertentu. Alamatnya baru terbaca di peramban.
  useEffect(() => {
    const target = linkedPlace();
    // oxlint-disable-next-line react/set-state-in-effect
    if (target !== null && target < pages.length) setIndex(target);
  }, [pages.length]);

  const openChapter = (number: number | null) => {
    if (number !== null) router.push(chapterHref({ kind: page.kind, id: page.novelId }, number));
  };
  const turn = (step: -1 | 1) => {
    const target = index + step;
    if (!paged || target < 0 || target >= pages.length) return openChapter(step < 0 ? prev : next);
    setIndex(target);
  };
  useArrowKeys(prefs.keyboard, turn);
  const changeMode = (patch: Partial<Prefs>) => {
    // Halaman yang sedang dilihat tetap sama saat cara bacanya diganti.
    if (patch.comicMode === 'halaman' && !paged) setIndex(currentPlace()?.index ?? index);
    update(patch);
  };
  const place = () => (paged ? index : (currentPlace()?.index ?? 0));

  return (
    <div data-hue={page.hue} className="flex min-h-dvh flex-col bg-bg">
      <ReaderBar
        page={page}
        title={title}
        prefs={prefs}
        update={changeMode}
        place={place}
        progress={paged ? (index + 1) / pages.length : undefined}
        hidden={full && bare}
      >
        {supported && (
          <button type="button" aria-label="Layar penuh" aria-pressed={full} onClick={() => { setBare(false); toggle(); }} className="icon-btn">
            <Icon name={full ? 'fullscreen_exit' : 'fullscreen'} size={20} />
          </button>
        )}
      </ReaderBar>
      <h1 className="sr-only">
        Bab {page.number}: {title}
      </h1>
      <div className="mx-auto flex w-full max-w-[848px] flex-col gap-4 px-4 py-4 empty:hidden sm:px-6">
        {banner}
        <ChapterStatus page={page} status={status} offline={offline} unseen={false} onRetry={retry} />
      </div>
      <main className="flex flex-1 flex-col">
        {paged ? (
          <PagedView page={page} index={index} onTurn={turn} onTap={() => setBare((b) => !b)} />
        ) : (
          pages.length > 0 && <ScrollView page={page} start={index} onTap={() => setBare((b) => !b)} />
        )}
        <div className="mx-auto mt-auto w-full max-w-[848px] px-4 py-8 sm:px-6 lg:py-12">
          <ChapterEnd page={page} note={pages.length > 0 ? `${pages.length} halaman` : 'Komik'} />
        </div>
      </main>
    </div>
  );
}

const address = (hash: string, width: number) => `/media/${hash}/${width}`;

function Picture({ page, number, total, sizes, className }: { page: ComicPage; number: number; total: number; sizes: string; className: string }) {
  const [state, setState] = useState<'muat' | 'siap' | 'gagal'>('muat');
  const [attempt, setAttempt] = useState(0);
  if (state === 'gagal')
    return (
      <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 text-body text-muted">
        Halaman {number} gagal dimuat.
        <button type="button" onClick={() => { setAttempt((n) => n + 1); setState('muat'); }} className="link">
          Muat lagi
        </button>
      </div>
    );
  return (
    <img
      key={attempt}
      src={address(page.hash, 960)}
      srcSet={SOURCES.map((w) => `${address(page.hash, w)} ${w}w`).join(', ')}
      sizes={sizes}
      width={page.width}
      height={page.height}
      alt={`Halaman ${number} dari ${total}`}
      decoding="async"
      draggable={false}
      onLoad={() => setState('siap')}
      onError={() => setState('gagal')}
      className={className}
    />
  );
}

/** Semua halaman tersusun ke bawah. Kotaknya sudah setinggi gambarnya, jadi tidak ada yang meloncat saat dimuat. */
function ScrollView({ page, start, onTap }: { page: ChapterPage; start: number; onTap: () => void }) {
  const { pages } = page;
  const column = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState<ReadonlySet<number>>(() => new Set([start, start + 1]));
  useProgress(page.chapterId, start, true);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        setNear((old) => {
          const now = new Set(old);
          for (const { target, isIntersecting } of entries) {
            const index = Number((target as HTMLElement).dataset.p);
            if (isIntersecting) now.add(index);
            else now.delete(index);
          }
          return now;
        }),
      { rootMargin: NEARBY },
    );
    for (const box of column.current!.children) observer.observe(box);
    return () => observer.disconnect();
  }, [pages.length]);
  return (
    <div ref={column} onClick={onTap} className="mx-auto w-full" style={{ maxWidth: COLUMN }}>
      {pages.map((picture, i) => (
        <div key={i} id={`p${i}`} data-p={i} style={{ aspectRatio: `${picture.width} / ${picture.height}` }} className="w-full scroll-mt-16 bg-surface">
          {near.has(i) && (
            <Picture page={picture} number={i + 1} total={pages.length} sizes={`(min-width: ${COLUMN}px) ${COLUMN}px, 100vw`} className="block size-full" />
          )}
        </div>
      ))}
    </div>
  );
}

/** Satu halaman per layar. Sisi kiri mundur, sisi kanan maju. */
function PagedView({ page, index, onTurn, onTap }: { page: ChapterPage; index: number; onTurn: (step: -1 | 1) => void; onTap: () => void }) {
  const { pages, chapterId } = page;
  const last = index === pages.length - 1;
  const first = useRef(true);

  useEffect(() => {
    if (first.current && !last) {
      first.current = false;
      return;
    }
    first.current = false;
    const timer = setTimeout(() => sendProgress(chapterId, index, last), SETTLE);
    return () => clearTimeout(timer);
  }, [chapterId, index, last]);
  useEffect(() => {
    window.scrollTo(0, 0);
    // Halaman sesudahnya disiapkan supaya langsung tampil.
    const after = pages[index + 1];
    if (!after) return;
    const image = new Image();
    image.sizes = '100vw';
    image.srcset = SOURCES.map((w) => `${address(after.hash, w)} ${w}w`).join(', ');
  }, [index, pages]);

  const side = 'absolute inset-y-0 flex w-1/4 items-center text-muted opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100';
  return (
    <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center gap-2 px-2">
      <div onClick={onTap} className="relative flex h-[calc(100dvh-7.5rem)] w-full items-center justify-center">
        <Picture
          key={index}
          page={pages[index]!}
          number={index + 1}
          total={pages.length}
          sizes="(min-width: 1024px) 1000px, 100vw"
          className="max-h-full w-auto max-w-full bg-surface object-contain"
        />
        <button type="button" aria-label="Halaman sebelumnya" onClick={(e) => { e.stopPropagation(); onTurn(-1); }} className={`${side} left-0 justify-start`}>
          <span className="rounded-sm bg-elevated p-2">
            <Icon name="chevron_left" size={24} />
          </span>
        </button>
        <button type="button" aria-label="Halaman berikutnya" onClick={(e) => { e.stopPropagation(); onTurn(1); }} className={`${side} right-0 justify-end`}>
          <span className="rounded-sm bg-elevated p-2">
            <Icon name="chevron_right" size={24} />
          </span>
        </button>
      </div>
      <p role="status" className="text-body-sm tabular-nums text-muted">
        Halaman {index + 1} dari {pages.length}
      </p>
    </div>
  );
}

const watchFullscreen = (notify: () => void) => {
  document.addEventListener('fullscreenchange', notify);
  return () => document.removeEventListener('fullscreenchange', notify);
};
const never = () => () => {};

function useFullscreen() {
  const full = useSyncExternalStore(watchFullscreen, () => document.fullscreenElement !== null, () => false);
  const supported = useSyncExternalStore(never, () => document.fullscreenEnabled === true, () => false);
  const toggle = useCallback(() => {
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
  }, []);
  return { full, supported, toggle };
}
