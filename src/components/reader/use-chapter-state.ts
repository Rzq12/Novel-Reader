'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { ChapterPage, ReadingStatus } from '@/lib/reading-page';
import { progressSent, request } from './request';

const POLL = 5000;

/** Membuka bab di server, lalu memantau sampai terjemahannya siap, gagal, atau ditunda. */
export function useChapterState({ chapterId, source, translation, status: initial }: ChapterPage) {
  const router = useRouter();
  const [status, setStatus] = useState<ReadingStatus>(initial);
  const [offline, setOffline] = useState(false);
  const [opened, setOpened] = useState(false);

  const call = useCallback(
    async (action: 'open' | 'state' | 'retry') => {
      try {
        const method = action === 'state' ? 'GET' : 'POST';
        setStatus(await request<ReadingStatus>(`/api/chapters/${chapterId}/${action}`, undefined, method));
        setOffline(false);
      } catch {
        setOffline(true);
        setStatus((s) => ({ ...s }));
      }
    },
    [chapterId],
  );

  // Prefetch dan tab latar belakang tidak boleh memotong kuota, jadi bab baru dibuka saat benar-benar terlihat.
  useEffect(() => {
    if (opened) return;
    const open = () => {
      if (document.visibilityState !== 'visible') return;
      setOpened(true);
      void progressSent().then(() => call('open'));
    };
    open();
    document.addEventListener('visibilitychange', open);
    return () => document.removeEventListener('visibilitychange', open);
  }, [opened, call]);

  const waiting = (status.state === 'antre' || status.state === 'belum_diambil') && status.deferredUntil === null;
  useEffect(() => {
    if (!opened || !waiting) return;
    const timer = setTimeout(() => void call('state'), POLL);
    return () => clearTimeout(timer);
  }, [opened, waiting, status, call]);

  // Isi yang baru siap diambil dari server. Teks yang sedang dibaca tidak berubah karenanya.
  const stale = (status.hasSource && !source) || (status.state === 'diterjemahkan' && !translation);
  useEffect(() => {
    if (stale) router.refresh();
  }, [stale, status, router]);

  return { status, offline, retry: () => void call('retry') };
}
