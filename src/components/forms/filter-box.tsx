'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Icon } from '../ui/icon';

const WAIT = 300;

/** Kotak saring yang mengganti alamat halaman sambil diketik. Tanpa JavaScript tetap berjalan sebagai formulir biasa. */
export function FilterBox(props: { action: string; value: string; label: string; keep?: Record<string, string>; live?: boolean; className?: string }) {
  const { action, value, label, keep = {}, live = false, className = 'md:w-72' } = props;
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = (q: string) => {
    if (!live) return;
    clearTimeout(timer.current);
    const params = new URLSearchParams(keep);
    if (q.trim()) params.set('q', q);
    timer.current = setTimeout(() => router.replace(params.size > 0 ? `${action}?${params}` : action, { scroll: false }), WAIT);
  };
  return (
    <form action={action} role="search" className={`w-full ${className}`}>
      {Object.entries(keep).map(([name, kept]) => (
        <input key={name} type="hidden" name={name} value={kept} />
      ))}
      <label className="relative flex items-center">
        <span className="sr-only">{label}</span>
        <Icon name="search" className="pointer-events-none absolute left-3 text-muted" />
        <input
          type="search"
          name="q"
          defaultValue={value}
          placeholder={label}
          autoComplete="off"
          maxLength={100}
          onChange={(e) => type(e.target.value)}
          className="field pl-10"
        />
      </label>
    </form>
  );
}
