'use client';

import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { chapterHref, LANGUAGES } from '@/lib/labels';
import { WIDTHS, type Prefs } from '@/lib/prefs';
import type { ChapterPage } from '@/lib/reading-page';
import { plainText, renderInline } from '@/lib/text/inline';
import { usePrefs } from '../use-prefs';
import { ChapterEnd, ReaderBar } from './bar';
import { ChapterStatus } from './chapter-status';
import { currentPlace, goTo, type Place } from './position';
import { useChapterState } from './use-chapter-state';
import { useArrowKeys } from './use-keys';
import { useProgress } from './use-progress';

type Version = 'terjemahan' | 'asli';
const FONT_NAMES = { literata: 'Literata', sofia: 'Sofia Sans' };

/** `banner` berisi keterangan khusus admin, misalnya terjemahan yang menunggu tinjauan. */
export function Reader({ page, prefs: initialPrefs, banner }: { page: ChapterPage; prefs: Prefs; banner?: ReactNode }) {
  const { source, translation, number, prev, next } = page;
  const router = useRouter();
  const [prefs, update] = usePrefs(initialPrefs);
  const { status, offline, retry } = useChapterState(page);

  // Bahasa dipilih sekali saat teks pertama kali ada. Setelah itu hanya pembaca yang menggantinya.
  const [version, setVersion] = useState<Version | null>(null);
  const [unseen, setUnseen] = useState(false);
  if (version === null && (translation ?? source)) {
    setVersion(translation ? 'terjemahan' : 'asli');
    setUnseen(!translation);
  }

  const keep = useRef<Place | null>(null);
  const show = (to: Version) => {
    keep.current = currentPlace();
    setVersion(to);
    setUnseen(false);
  };
  useLayoutEffect(() => {
    if (keep.current) goTo(keep.current);
    keep.current = null;
  }, [version]);

  const original = version !== 'terjemahan';
  const text = (original ? source : translation) ?? source ?? translation;
  const language = original ? page.language : 'id';
  useProgress(page.chapterId, prefs.restore ? page.paragraph : 0, text !== null);
  useArrowKeys(prefs.keyboard, (step) => {
    const target = step < 0 ? prev : next;
    if (target !== null) router.push(chapterHref({ kind: page.kind, id: page.novelId }, target));
  });
  const title = (original ? null : page.titleId) ?? page.titleSrc;
  const style = {
    '--read-size': `${prefs.fontSize}px`,
    '--read-leading': prefs.lineHeight,
    '--read-width': WIDTHS[prefs.width],
  } as CSSProperties;

  return (
    <div data-hue={page.hue} style={style} className="flex min-h-dvh flex-col">
      <ReaderBar page={page} title={title} prefs={prefs} update={update} place={() => currentPlace()?.index ?? 0}>
        {translation && source && (
          <button
            type="button"
            aria-label={`${page.language.toUpperCase()}: teks ${LANGUAGES[page.language] ?? 'asli'}`}
            aria-pressed={original}
            onClick={() => show(original ? 'terjemahan' : 'asli')}
            className="icon-btn text-label-lg aria-pressed:bg-soft aria-pressed:text-on-soft"
          >
            {page.language.toUpperCase()}
          </button>
        )}
      </ReaderBar>

      <main
        className={`mx-auto flex w-full max-w-[calc(var(--read-width)+2rem)] flex-1 flex-col gap-6 px-4 py-8 sm:gap-8 text-(length:--read-size) sm:max-w-[calc(var(--read-width)+3rem)] sm:px-6 sm:py-12 lg:py-16 ${prefs.font === 'sofia' ? 'font-ui' : 'font-read'}`}
      >
        <header className="flex flex-col gap-1 border-b border-line pb-4 font-ui sm:gap-2 sm:pb-8">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-label uppercase tracking-wider text-hue">{page.novelTitle}</span>
            {page.minutes !== null && <span className="shrink-0 text-body-sm tabular-nums text-muted">{page.minutes} mnt baca</span>}
          </div>
          <div className="flex items-baseline gap-2 sm:gap-4 sm:pt-2">
            <span className="font-display text-chapter-sm tabular-nums text-hue sm:text-chapter">{number}</span>
            <h1 lang={language} className="min-w-0 text-balance break-words font-display text-display-sm sm:text-display-lg">
              <span className="sr-only">Bab {number}: </span>
              {title}
            </h1>
          </div>
        </header>
        {banner && <div className="font-ui">{banner}</div>}
        <div className="font-ui empty:hidden">
          <ChapterStatus page={page} status={status} offline={offline} unseen={unseen} onRetry={retry} />
        </div>

        {text && (
          <article
            lang={language}
            className={`flex flex-col gap-4 whitespace-pre-line text-pretty break-words leading-(--read-leading) sm:gap-6 ${prefs.justify ? 'hyphens-auto text-justify' : ''}`}
          >
            {text.map((paragraph, i) => (
              <p key={i} id={`p${i}`} data-p={i} className={`scroll-mt-20 ${/^[\s*]+$/.test(plainText(paragraph)) ? 'text-center' : ''}`}>
                {renderInline(paragraph)}
              </p>
            ))}
          </article>
        )}
        <div className="mt-auto pt-8">
          <ChapterEnd page={page} note={`${FONT_NAMES[prefs.font]} · ${prefs.fontSize}px`} />
        </div>
      </main>

      {unseen && translation && (
        <div className="sticky inset-x-0 bottom-0 z-10 border-t border-hue bg-bg p-3">
          <button type="button" onClick={() => show('terjemahan')} className="btn mx-auto flex w-full max-w-md">
            Terjemahan siap, tampilkan
          </button>
        </div>
      )}
    </div>
  );
}
