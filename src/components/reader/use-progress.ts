'use client';

import { useLayoutEffect, useRef } from 'react';
import { currentPlace, goTo, linkedPlace, reachedEnd, type Place } from './position';
import { sendProgress } from './request';

const SETTLE = 2000;
/** Gulir hanya dihitung setelah salah satu dari ini. Halaman juga bisa bergeser sendiri, misalnya saat huruf selesai dimuat. */
const GESTURES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Memulihkan posisi baca, dan menyimpannya setelah pembaca menggulir. */
export function useProgress(chapterId: number, start: number, hasText: boolean): void {
  const moved = useRef(false);

  useLayoutEffect(() => {
    const target = linkedPlace() ?? start;
    if (!hasText || target === 0) return;
    const restore = () => {
      if (!moved.current) goTo({ index: target, offset: 0 });
    };
    restore();
    // Huruf yang baru selesai dimuat mengubah tinggi teks.
    void document.fonts?.ready.then(restore);
  }, [hasText, start]);

  // Layout effect, supaya pendengarnya dilepas sebelum isi halaman diganti dan layar bergeser ke atas.
  useLayoutEffect(() => {
    let touched = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Dicatat saat menggulir. Waktu halaman dilepas, teksnya sudah milik bab lain.
    let place: Place | null = null;
    let finished = false;
    const send = () => {
      clearTimeout(timer);
      timer = undefined;
      if (place) sendProgress(chapterId, place.index, finished);
    };
    const onGesture = () => {
      touched = true;
    };
    const onScroll = () => {
      if (!touched) return;
      moved.current = true;
      place = currentPlace() ?? place;
      finished ||= reachedEnd();
      clearTimeout(timer);
      timer = setTimeout(send, SETTLE);
    };
    const onLeave = () => {
      if (timer !== undefined && document.visibilityState === 'hidden') send();
    };
    // Bab yang muat dalam satu layar tidak pernah digulir, jadi dianggap selesai setelah dibuka sebentar.
    const { scrollHeight } = document.documentElement;
    if (hasText && scrollHeight > 0 && scrollHeight <= window.innerHeight) {
      place = currentPlace();
      finished = true;
      timer = setTimeout(send, SETTLE);
    }
    for (const name of GESTURES) window.addEventListener(name, onGesture, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onLeave);
    return () => {
      if (timer !== undefined) send();
      for (const name of GESTURES) window.removeEventListener(name, onGesture);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onLeave);
    };
  }, [chapterId, hasText]);
}
