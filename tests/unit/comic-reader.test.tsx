// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ComicReader } from '@/components/reader/comic-reader';
import { DEFAULT_PREFS, type Prefs } from '@/lib/prefs';
import type { ChapterPage } from '@/lib/reading-page';

const push = vi.fn();
const router = { refresh: vi.fn(), push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() };
let sent: { url: string; body: unknown }[];
/** Dipanggil seperti browser saat kotak halaman mendekati atau menjauhi layar. */
let see: (index: number, visible: boolean) => void;

const page: ChapterPage = {
  chapterId: 7, novelId: 3, kind: 'komik', novelTitle: 'Komik Contoh', hue: 'laut', number: 2, titleSrc: 'Hujan', titleId: null, language: 'id',
  source: null, translation: null, pages: Array.from({ length: 5 }, (_, i) => ({ hash: `h${i + 1}`, width: 800, height: 1200 })), paragraph: 0,
  prev: 1, next: 3, prevTitle: null, nextTitle: null, position: 2, total: 3, minutes: 0, sourceUrl: null, marked: false, draft: false, review: null, untranslated: null,
  status: { state: 'asli', hasSource: true, deferredUntil: null, error: null, notice: null },
};
const open = (prefs: Partial<Prefs> = {}, patch: Partial<ChapterPage> = {}) =>
  render(
    <AppRouterContext.Provider value={router as never}>
      <ComicReader page={{ ...page, ...patch }} prefs={{ ...DEFAULT_PREFS, ...prefs }} />
    </AppRouterContext.Provider>,
  );
const pictures = () => screen.queryAllByRole('img').map((img) => img.getAttribute('alt'));
const progress = () => sent.filter((c) => c.url === '/api/progress').map((c) => c.body);
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  push.mockReset();
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('scrollBy', vi.fn());
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    sent.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(page.status);
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      boxes: Element[] = [];
      constructor(notify: (entries: unknown[]) => void) {
        see = (index, isIntersecting) => act(() => notify([{ target: this.boxes[index], isIntersecting }]));
      }
      observe(box: Element) {
        this.boxes.push(box);
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('gulir: kotak semua halaman sudah setinggi gambarnya, tetapi hanya gambar di dekat layar yang dimuat', () => {
  const { container } = open({ comicMode: 'gulir' });
  const boxes = [...container.querySelectorAll<HTMLElement>('[data-p]')];
  expect(boxes.map((box) => box.style.aspectRatio)).toEqual(Array(5).fill('800 / 1200'));
  expect(pictures()).toEqual(['Halaman 1 dari 5', 'Halaman 2 dari 5']);
  see(2, true);
  see(0, false);
  expect(pictures()).toEqual(['Halaman 2 dari 5', 'Halaman 3 dari 5']);
});

test('per halaman: panah berpindah halaman, lalu bab, dan posisinya dikirim setelah berhenti', async () => {
  open({ comicMode: 'halaman' }, { paragraph: 2 });
  expect(pictures()).toEqual(['Halaman 3 dari 5']);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  await tick(300);
  fireEvent.click(screen.getByRole('button', { name: 'Halaman berikutnya' }));
  expect(pictures()).toEqual(['Halaman 5 dari 5']);
  await tick(1000);
  expect(progress()).toEqual([{ chapterId: 7, paragraph: 4, finished: true }]);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(push).toHaveBeenCalledWith('/komik/3/bab/3');
});

test('halaman pertama mundur ke bab sebelumnya, dan panah bisa dimatikan', () => {
  open({ comicMode: 'halaman' });
  fireEvent.click(screen.getByRole('button', { name: 'Halaman sebelumnya' }));
  expect(push).toHaveBeenCalledWith('/komik/3/bab/1');
  cleanup();
  push.mockReset();
  open({ comicMode: 'halaman', keyboard: false });
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(pictures()).toEqual(['Halaman 1 dari 5']);
});

test('gambar yang gagal bisa dimuat lagi', () => {
  open({ comicMode: 'halaman' });
  fireEvent.error(screen.getByRole('img'));
  expect(screen.getByText('Halaman 1 gagal dimuat.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Muat lagi' }));
  expect(pictures()).toEqual(['Halaman 1 dari 5']);
});
