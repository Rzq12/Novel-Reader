'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PREFS_COOKIE, PREFS_SECONDS, type Prefs } from '@/lib/prefs';
import { request } from './reader/request';

const SETTLE = 400;

/** Pengaturan yang langsung berlaku di layar, lalu disimpan ke cookie dan ke akun. */
export function usePrefs(initial: Prefs): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState(initial);
  const latest = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const send = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    // Kalau gagal, pilihan tetap berlaku di perangkat ini lewat cookie.
    void request('/api/prefs', latest.current).catch(() => undefined);
  }, []);
  useEffect(() => () => void (timer.current !== undefined && send()), [send]);

  const update = useCallback(
    (patch: Partial<Prefs>) => {
      const next = { ...latest.current, ...patch };
      latest.current = next;
      const root = document.documentElement;
      root.dataset.theme = next.theme;
      if (next.accent) delete root.dataset.accent;
      else root.dataset.accent = 'off';
      document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=${PREFS_SECONDS}; samesite=lax`;
      setPrefs(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(send, SETTLE);
    },
    [send],
  );
  return [prefs, update];
}
