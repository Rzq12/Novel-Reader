'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Memuat ulang data halaman selama masih ada yang dikerjakan di latar belakang. */
export function AutoRefresh({ seconds = 4 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
