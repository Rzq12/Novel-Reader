'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { ChapterPage, ReadingStatus } from '@/lib/reading-page';
import { progressSent, request } from './request';

const POLL = 5000;

const noSubscription = () => () => {};

/** Halaman ini datang dari muat ulang atau pemulihan tab, bukan dari pembaca yang baru membukanya. */
function useRestored(): boolean {
  // true hanya kalau komponen ini berasal dari HTML dokumen, bukan dari perpindahan di dalam aplikasi.
  const fromDocument = useSyncExternalStore(noSubscription, () => false, () => true);
  const [initial] = useState(fromDocument);
  if (!initial || typeof window === 'undefined') return false;
  if ((document as { wasDiscarded?: boolean }).wasDiscarded) return true;
  const [entry] = (performance.getEntriesByType?.('navigation') ?? []) as PerformanceNavigationTiming[];
  return entry !== undefined && entry.type !== 'navigate';
}

/** Membuka bab di server, lalu memantau sampai terjemahannya siap, gagal, atau ditunda. */
export function useChapterState({ chapterId, source, translation, pages, status: initial }: ChapterPage) {
  const router = useRouter();
  const [status, setStatus] = useState<ReadingStatus>(initial);
  const [offline, setOffline] = useState(false);
  const [visible, setVisible] = useState(false);
  /** Server sudah tahu bab ini dibuka. Sebelum itu, permintaan buka terus diulang. */
  const [opened, setOpened] = useState(false);
  const restored = useRestored();

  const call = useCallback(
    async (action: 'open' | 'state' | 'retry') => {
      try {
        const method = action === 'state' ? 'GET' : 'POST';
        // Tab lama yang dimuat ulang tidak boleh menjadi bacaan terakhir.
        const body = action === 'open' && restored ? { restored } : undefined;
        setStatus(await request<ReadingStatus>(`/api/chapters/${chapterId}/${action}`, body, method));
        setOffline(false);
        if (action !== 'state') setOpened(true);
      } catch {
        setOffline(true);
        setStatus((s) => ({ ...s }));
      }
    },
    [chapterId, restored],
  );

  // Prefetch dan tab latar belakang tidak boleh memotong kuota, jadi bab baru dibuka saat benar-benar terlihat.
  useEffect(() => {
    if (visible) return;
    const open = () => {
      if (document.visibilityState !== 'visible') return;
      setVisible(true);
      void progressSent().then(() => call('open'));
    };
    open();
    document.addEventListener('visibilitychange', open);
    return () => document.removeEventListener('visibilitychange', open);
  }, [visible, call]);

  const waiting = (status.state === 'antre' || status.state === 'belum_diambil') && status.deferredUntil === null;
  useEffect(() => {
    if (!visible || (opened && !waiting) || (!opened && !offline)) return;
    const timer = setTimeout(() => void call(opened ? 'state' : 'open'), POLL);
    return () => clearTimeout(timer);
  }, [visible, opened, offline, waiting, status, call]);

  // Isi yang baru siap diambil dari server. Teks yang sedang dibaca tidak berubah karenanya.
  const loaded = source !== null || pages.length > 0;
  const stale = (status.hasSource && !loaded) || (status.state === 'diterjemahkan' && !translation);
  useEffect(() => {
    if (stale) router.refresh();
  }, [stale, status, router]);

  return { status, offline, retry: () => void call('retry') };
}
