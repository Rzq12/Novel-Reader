// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useLayoutEffect, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Reader } from '@/components/reader/reader';
import { DEFAULT_PREFS } from '@/lib/prefs';
import type { ChapterPage, ReadingStatus } from '@/lib/reading-page';

const refresh = vi.fn();
const router = { refresh, push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() };
let calls: { url: string; method: string; body: unknown }[];
let status: ReadingStatus;
let scrolled: number;
/** Posisi atas tiap paragraf terhadap layar. Tinggi paragraf 100. */
let tops: (index: number) => number;

const WAITING: ReadingStatus = { state: 'antre', hasSource: true, deferredUntil: null, error: null, notice: null };
const DONE: ReadingStatus = { ...WAITING, state: 'diterjemahkan' };
const base: ChapterPage = {
  chapterId: 7,
  novelId: 3,
  kind: 'novel',
  novelTitle: 'Novel Contoh',
  hue: 'laut',
  number: 12,
  titleSrc: 'The Gate',
  titleId: null,
  language: 'en',
  source: ['One.', 'Two.', 'Three.'],
  translation: null,
  pages: [],
  paragraph: 0,
  prev: 11,
  next: 13,
  prevTitle: 'The Road',
  nextTitle: 'The Tower',
  position: 12,
  total: 20,
  minutes: 4,
  sourceUrl: null,
  marked: false,
  draft: false,
  review: null,
  untranslated: null,
  status: WAITING,
};
const translated: Partial<ChapterPage> = { titleId: 'Gerbang', translation: ['Satu.', 'Dua.', 'Tiga.'], status: DONE };
const view = (page: Partial<ChapterPage>) => (
  <AppRouterContext.Provider value={router as never}>
    <Reader key={page.chapterId ?? base.chapterId} page={{ ...base, ...page }} prefs={DEFAULT_PREFS} />
  </AppRouterContext.Provider>
);
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const visibility = (value: string) => {
  Object.defineProperty(document, 'visibilityState', { value, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};
/** Pemilik menggulir: ada gerakan jari atau roda mouse, lalu halaman bergeser. */
const scroll = () => {
  fireEvent.wheel(window);
  fireEvent.scroll(window);
};
const progressCalls = () => calls.filter((c) => c.url === '/api/progress');

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  scrolled = 0;
  tops = (i) => 60 + i * 100;
  refresh.mockReset();
  visibility('visible');
  vi.stubGlobal('scrollBy', (_: number, y: number) => void (scrolled += y));
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(status);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = tops(Number((this as HTMLElement).dataset.p ?? 0));
    return { top, bottom: top + 100, height: 100 } as DOMRect;
  });
  status = WAITING;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('bab dibuka sekali lewat POST, dan hanya kalau tabnya terlihat', async () => {
  visibility('hidden');
  render(view({}));
  await tick(0);
  expect(calls).toEqual([]);
  await act(async () => visibility('visible'));
  await tick(0);
  expect(calls).toEqual([{ url: '/api/chapters/7/open', method: 'POST', body: null }]);
});

test('kalau pembukaan bab gagal, dicoba lagi sampai berhasil', async () => {
  const answer = globalThis.fetch;
  let down = true;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const res = await answer(url, init);
    if (down) throw new TypeError('Failed to fetch');
    return res;
  });
  render(view({}));
  await tick(0);
  await tick(5000);
  expect(calls.map((c) => c.url)).toEqual(['/api/chapters/7/open', '/api/chapters/7/open']);
  expect(screen.getByText(/Server tidak menjawab/)).toBeDefined();
  down = false;
  await tick(5000);
  await tick(5000);
  expect(calls.map((c) => c.url.split('/').at(-1))).toEqual(['open', 'open', 'open', 'state']);
});

test('halaman yang dimuat ulang tidak mengaku baru dibuka', async () => {
  const load = async (type: string) => {
    const container = document.body.appendChild(document.createElement('div'));
    calls = [];
    Object.defineProperty(performance, 'getEntriesByType', { value: () => [{ type }], configurable: true });
    container.innerHTML = renderToString(view({}));
    const { unmount } = render(view({}), { container, hydrate: true });
    await tick(0);
    unmount();
    return calls[0]!.body;
  };
  expect(await load('navigate')).toBeNull();
  expect(await load('reload')).toEqual({ restored: true });
  expect(await load('back_forward')).toEqual({ restored: true });
  // Tab yang dibuang peramban untuk menghemat memori, lalu dibuka lagi.
  Object.defineProperty(document, 'wasDiscarded', { value: true, configurable: true });
  expect(await load('navigate')).toEqual({ restored: true });
  // Pindah bab di dalam aplikasi adalah pembukaan baru, walau dokumennya dulu dimuat ulang.
  calls = [];
  render(view({}));
  await tick(0);
  expect(calls[0]!.body).toBeNull();
});

test('teks Inggris tetap tampil sampai pemilik menekan tombol', async () => {
  const { rerender } = render(view({}));
  await tick(0);
  expect(screen.getByText('One.')).toBeDefined();
  expect(screen.getByText('Sedang diterjemahkan. Sementara ini teks Inggrisnya.')).toBeDefined();
  status = DONE;
  await tick(5000);
  expect(refresh).toHaveBeenCalledTimes(1);
  rerender(view(translated));
  expect(screen.getByText('One.')).toBeDefined();
  expect(screen.queryByText('Satu.')).toBeNull();
  // Panel di atas teks tidak hilang, supaya teks yang sedang dibaca tidak meloncat.
  expect(screen.getByText('Terjemahan sudah siap. Teks di bawah ini masih bahasa Inggris.')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Terjemahan siap, tampilkan' }));
  expect(screen.getByText('Satu.')).toBeDefined();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Gerbang');
  expect(screen.queryByRole('button', { name: 'Terjemahan siap, tampilkan' })).toBeNull();
  expect(screen.queryByText(/Terjemahan sudah siap/)).toBeNull();
});

test('kalau belum ada teks sama sekali, terjemahan langsung tampil', async () => {
  const { rerender } = render(view({ source: null, status: { ...WAITING, hasSource: false } }));
  expect(screen.getByText('Mengambil bab dari HangulPlanet.')).toBeDefined();
  rerender(view(translated));
  await tick(0);
  expect(screen.getByText('Satu.')).toBeDefined();
});

test('pemeriksaan status berhenti setelah selesai atau ditunda', async () => {
  status = { ...WAITING, deferredUntil: Date.now() + 3_600_000 };
  render(view({}));
  await tick(0);
  expect(screen.getByText('Batas harian tercapai. Terjemahan lanjut pukul 00.00 WIB.')).toBeDefined();
  const before = calls.length;
  await tick(60_000);
  expect(calls).toHaveLength(before);
});

test('gagal: alasan dan tombol coba lagi', async () => {
  status = { ...WAITING, state: 'gagal', error: 'AI tidak menerjemahkan 1 dari 3 paragraf.' };
  render(view({ status }));
  await tick(0);
  expect(screen.getByText(/Belum diterjemahkan\. AI tidak menerjemahkan 1 dari 3 paragraf\./)).toBeDefined();
  status = WAITING;
  fireEvent.click(screen.getByRole('button', { name: 'Coba terjemahkan lagi' }));
  await tick(0);
  expect(calls.at(-1)).toMatchObject({ url: '/api/chapters/7/retry', method: 'POST' });
  expect(screen.getByText('Sedang diterjemahkan. Sementara ini teks Inggrisnya.')).toBeDefined();
});

test('bab yang terkunci memberi admin alasan dan jalan ke pengaturan izin, pembaca hanya tautan sumbernya', () => {
  const locked: Partial<ChapterPage> = { source: null, sourceUrl: 'https://hangulplanet.com/novel/contoh/chapter-12', status: { ...WAITING, state: 'terkunci', hasSource: false } };
  const { rerender } = render(view({ ...locked, untranslated: 'Izin karya ini belum diperiksa.' }));
  expect(screen.getByText(/Izin karya ini belum diperiksa\./)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Atur izin karya' }).getAttribute('href')).toBe('/admin/karya/3#izin');
  rerender(view(locked));
  expect(screen.getByText(/^Teksnya belum punya izin untuk ditampilkan di sini\./)).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Atur izin karya' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Baca di situs aslinya' })).toBeTruthy();
});

test('bab yang tampil dalam bahasa asli karena izinnya kurang menjelaskan sebabnya', () => {
  render(view({ untranslated: 'Izin karya ini belum diperiksa.', status: { ...WAITING, state: 'asli' } }));
  expect(screen.getByText('Bab ini belum diterjemahkan. Izin karya ini belum diperiksa.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Atur izin karya' }).getAttribute('href')).toBe('/admin/karya/3#izin');
});

test('tombol EN mengganti bahasa di paragraf yang sama', async () => {
  render(view(translated));
  await tick(0);
  // Setelah bahasa diganti, paragraf teratas bergeser 40px dan harus dikembalikan.
  tops = (i) => -90 + i * 100 + 56;
  const toggle = screen.getByRole('button', { name: 'EN: teks Inggris' });
  expect(toggle.getAttribute('aria-pressed')).toBe('false');
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const shift = document.body.textContent!.includes('One.') ? 40 : 0;
    const top = tops(Number((this as HTMLElement).dataset.p ?? 0)) + shift;
    return { top, bottom: top + 100, height: 100 } as DOMRect;
  });
  fireEvent.click(toggle);
  expect(screen.getByText('Two.')).toBeDefined();
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  expect(scrolled).toBe(40);
});

test('tanpa terjemahan tidak ada tombol EN', () => {
  render(view({}));
  expect(screen.queryByRole('button', { name: 'EN: teks Inggris' })).toBeNull();
});

test('posisi dikirim 2 detik setelah berhenti menggulir', async () => {
  render(view(translated));
  await tick(1000);
  tops = (i) => -150 + i * 100;
  scroll();
  await tick(1500);
  scroll();
  await tick(1900);
  expect(progressCalls()).toEqual([]);
  await tick(200);
  expect(progressCalls()).toEqual([{ url: '/api/progress', method: 'POST', body: { chapterId: 7, paragraph: 2, finished: true } }]);
});

test('tab yang hanya kembali aktif tidak mengirim posisi', async () => {
  render(view({ ...translated, paragraph: 2 }));
  await tick(0);
  fireEvent.scroll(window); // akibat pemulihan posisi, bukan gerakan pemilik
  await tick(5000);
  await act(async () => visibility('hidden'));
  await act(async () => visibility('visible'));
  await tick(5000);
  expect(progressCalls()).toEqual([]);
});

test('gulir tepat setelah halaman tampil tetap tersimpan', async () => {
  render(view(translated));
  await tick(50);
  tops = (i) => -50 + i * 100;
  scroll();
  await tick(2100);
  expect(progressCalls()).toMatchObject([{ body: { paragraph: 1 } }]);
});

test('halaman yang bergeser sendiri tidak dianggap gerakan pemilik', async () => {
  render(view({ ...translated, paragraph: 2 }));
  await tick(4000); // huruf selesai dimuat lama setelah halaman tampil
  tops = (i) => -50 + i * 100;
  fireEvent.scroll(window);
  await tick(5000);
  expect(progressCalls()).toEqual([]);
});

test('posisi yang belum terkirim dikirim saat tab ditinggalkan', async () => {
  render(view(translated));
  await tick(1000);
  tops = (i) => -50 + i * 100;
  scroll();
  await act(async () => visibility('hidden'));
  expect(progressCalls()).toMatchObject([{ body: { paragraph: 1 } }]);
  await tick(5000);
  expect(progressCalls()).toHaveLength(1);
});

test('pindah bab: posisi bab lama dikirim utuh sebelum bab baru dibuka', async () => {
  const { rerender } = render(view(translated));
  await tick(1000);
  tops = (i) => -50 + i * 100;
  scroll();
  // Teks bab baru sudah tampil dari atas saat komponen lama dilepas.
  tops = (i) => 60 + i * 100;
  let release = () => {};
  const answer = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const res = await answer(url, init);
    if (url === '/api/progress') await new Promise<void>((done) => (release = done));
    return res;
  });
  rerender(view({ ...translated, chapterId: 8, number: 13 }));
  await tick(0);
  expect(progressCalls()).toMatchObject([{ body: { chapterId: 7, paragraph: 1 } }]);
  expect(calls.some((c) => c.url === '/api/chapters/8/open')).toBe(false);
  release();
  await tick(0);
  expect(calls.some((c) => c.url === '/api/chapters/8/open')).toBe(true);
});

test('halaman yang bergeser saat berpindah tidak mengubah posisi bab lama', async () => {
  // Peramban menggulir ke atas tepat setelah isi halaman diganti.
  function Shell({ children, id }: { children: ReactNode; id: number }) {
    useLayoutEffect(() => void window.dispatchEvent(new Event('scroll')), [id]);
    return children;
  }
  const shell = (page: Partial<ChapterPage>) => <Shell id={page.chapterId ?? 7}>{view({ ...translated, ...page })}</Shell>;
  const { rerender } = render(shell({}));
  await tick(1000);
  tops = (i) => -50 + i * 100;
  scroll();
  tops = (i) => 60 + i * 100;
  rerender(shell({ chapterId: 8, number: 13 }));
  await tick(5000);
  expect(progressCalls()).toMatchObject([{ body: { chapterId: 7, paragraph: 1 } }]);
});

test('bab baru tetap dibuka walau kiriman posisi tersangkut', async () => {
  const { rerender } = render(view(translated));
  await tick(1000);
  scroll();
  const answer = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === '/api/progress' ? new Promise(() => {}) : answer(url, init)));
  rerender(view({ ...translated, chapterId: 8, number: 13 }));
  await tick(3100);
  expect(calls.some((c) => c.url === '/api/chapters/8/open')).toBe(true);
});

test('posisi terakhir dipulihkan', async () => {
  render(view({ ...translated, paragraph: 2 }));
  expect(scrolled).toBeGreaterThan(0);
});

test('tombol bab hanya ada kalau babnya ada', () => {
  const { rerender } = render(view(translated));
  expect(screen.getByRole('link', { name: 'Bab 13' }).getAttribute('href')).toBe('/novel/3/bab/13');
  expect(screen.getByRole('link', { name: 'Bab 11' }).getAttribute('href')).toBe('/novel/3/bab/11');
  rerender(view({ ...translated, prev: null, next: null }));
  expect(screen.queryByRole('link', { name: /^Bab \d+/ })).toBeNull();
  expect(screen.getByText('Ini bab terakhir yang tersedia.')).toBeDefined();
});

test('pengaturan baca tersimpan di perangkat', () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  render(view(translated));
  fireEvent.click(screen.getByRole('button', { name: 'Pengaturan baca' }));
  fireEvent.click(screen.getByRole('button', { name: 'Night Ink' }));
  fireEvent.change(screen.getByRole('slider', { name: 'Ukuran huruf' }), { target: { value: '22' } });
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(decodeURIComponent(document.cookie)).toContain('"theme":"dark","fontSize":22');
  fireEvent.click(screen.getAllByRole('button', { name: 'Tutup' })[0]!);
  expect(document.querySelector('dialog')!.open).toBe(false);
});
