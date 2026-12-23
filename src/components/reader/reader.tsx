'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Prefs } from '@/lib/prefs';
import type { ChapterPage } from '@/lib/reading-page';
import { plainText, renderInline } from '@/lib/text/inline';
import { ChapterNumber } from '../chapter-number';
import { ChapterStatus } from './chapter-status';
import { currentPlace, goTo, type Place } from './position';
import { ReadingSettings } from './reading-settings';
import { useChapterState } from './use-chapter-state';
import { useProgress } from './use-progress';

type Language = 'id' | 'en';

export function Reader({ page, prefs: initialPrefs }: { page: ChapterPage; prefs: Prefs }) {
  const { source, translation, novelId, number, prev, next } = page;
  const [prefs, setPrefs] = useState(initialPrefs);
  const { status, offline, retry } = useChapterState(page);

  // Bahasa dipilih sekali saat teks pertama kali ada. Setelah itu hanya pemilik yang menggantinya.
  const [language, setLanguage] = useState<Language | null>(null);
  const [unseen, setUnseen] = useState(false);
  if (language === null && (translation ?? source)) {
    setLanguage(translation ? 'id' : 'en');
    setUnseen(!translation);
  }

  const keep = useRef<Place | null>(null);
  const show = (to: Language) => {
    keep.current = currentPlace();
    setLanguage(to);
    setUnseen(false);
  };
  useLayoutEffect(() => {
    if (keep.current) goTo(keep.current);
    keep.current = null;
  }, [language]);

  const english = language !== 'id';
  const text = (english ? source : translation) ?? source ?? translation;
  useProgress(page.chapterId, page.paragraph, text !== null);
  const title = (english ? null : page.titleId) ?? page.titleSrc;
  const typography = { '--read-size': `${prefs.fontSize}px`, '--read-leading': prefs.lineHeight } as CSSProperties;

  return (
    <div data-hue={page.hue} style={typography}>
      <header className="sticky top-0 z-10 border-b border-surface bg-bg">
        <div className="mx-auto flex h-12 max-w-[46rem] items-center gap-2 px-4">
          <Link href={`/novel/${novelId}`} className="link min-w-0 flex-1 no-underline hover:underline">
            <span className="truncate font-display text-xl font-bold">{page.novelTitle}</span>
          </Link>
          <ReadingSettings prefs={prefs} onChange={setPrefs} />
          {translation && source && (
            <button
              type="button"
              aria-label="EN: teks Inggris"
              aria-pressed={english}
              onClick={() => show(english ? 'id' : 'en')}
              className="link justify-center font-semibold no-underline aria-pressed:bg-ink aria-pressed:text-bg"
            >
              EN
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[46rem] px-4 pb-24 pt-10">
        <ChapterNumber value={number} size="chapter" />
        <h1 lang={english ? 'en' : undefined} className="mt-6 text-balance font-display text-4xl font-bold leading-none">
          <span className="sr-only">Bab {number}: </span>
          {title}
        </h1>
        <ChapterStatus status={status} offline={offline} unseen={unseen} onRetry={retry} />

        <article
          lang={english ? 'en' : 'id'}
          className="mt-10 max-w-[66ch] whitespace-pre-line break-words font-read text-(length:--read-size) leading-(--read-leading)"
        >
          {text?.map((paragraph, i) => (
            <p key={i} data-p={i} className={`mb-[1.1em] ${/^[\s*]+$/.test(plainText(paragraph)) ? 'text-center' : ''}`}>
              {renderInline(paragraph)}
            </p>
          ))}
        </article>

        {next === null && text && <p className="mt-10 text-muted">Ini bab terakhir yang tersedia.</p>}
        <nav aria-label="Pindah bab" className="mt-10 flex items-center justify-between gap-4">
          {prev === null ? (
            <Link href={`/novel/${novelId}`} className="link">
              Daftar bab
            </Link>
          ) : (
            <Link href={`/novel/${novelId}/bab/${prev}`} className="link">
              Bab {prev}
            </Link>
          )}
          {next === null ? (
            prev !== null && (
              <Link href={`/novel/${novelId}`} className="link">
                Daftar bab
              </Link>
            )
          ) : (
            <Link href={`/novel/${novelId}/bab/${next}`} className="btn px-8">
              Bab {next}
            </Link>
          )}
        </nav>
      </main>

      {unseen && translation && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-hue bg-bg p-3">
          <button type="button" onClick={() => show('id')} className="btn mx-auto flex w-full max-w-md">
            Terjemahan siap, tampilkan
          </button>
        </div>
      )}
    </div>
  );
}
