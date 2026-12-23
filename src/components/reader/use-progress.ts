'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { currentPlace, goTo } from './position';
import { request } from './request';

const SETTLE = 2000;
/** Gulir yang terjadi sesaat setelah posisi dipulihkan bukan gerakan pemilik. */
const RESTORE_WINDOW = 500;

/** Memulihkan posisi baca, dan menyimpannya setelah pemilik menggulir. */
export function useProgress(chapterId: number, start: number, hasText: boolean): void {
  const restoredAt = useRef(0);
  const moved = useRef(false);

  useLayoutEffect(() => {
    if (!hasText || moved.current) return;
    const restore = () => {
      if (moved.current || start === 0) return;
      restoredAt.current = Date.now();
      goTo({ index: start, offset: 0 });
    };
    restoredAt.current = Date.now();
    restore();
    // Huruf yang baru selesai dimuat mengubah tinggi teks.
    void document.fonts?.ready.then(restore);
  }, [hasText, start]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      clearTimeout(timer);
      timer = undefined;
      const place = currentPlace();
      // Posisi berikutnya akan dikirim lagi, jadi kegagalan di sini tidak perlu mengganggu bacaan.
      if (place) request('/api/progress', { chapterId, paragraph: place.index }).catch(() => undefined);
    };
    const onScroll = () => {
      if (Date.now() - restoredAt.current < RESTORE_WINDOW) return;
      moved.current = true;
      clearTimeout(timer);
      timer = setTimeout(send, SETTLE);
    };
    const onLeave = () => {
      if (timer !== undefined && document.visibilityState === 'hidden') send();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onLeave);
    return () => {
      if (timer !== undefined) send();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onLeave);
    };
  }, [chapterId]);
}
