'use client';

import { useRef } from 'react';
import { FONT_SIZE, LINE_HEIGHT, PREFS_COOKIE, type Prefs, type Theme } from '@/lib/prefs';

const THEMES: [Theme, string][] = [
  ['system', 'Ikuti perangkat'],
  ['light', 'Terang'],
  ['dark', 'Gelap'],
];
const YEAR = 31_536_000;

export function ReadingSettings({ prefs, onChange }: { prefs: Prefs; onChange: (prefs: Prefs) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    document.documentElement.dataset.theme = next.theme;
    document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=${YEAR}; samesite=lax`;
    onChange(next);
  };
  return (
    <>
      <button type="button" aria-label="Aa: tampilan bacaan" onClick={() => dialog.current?.showModal()} className="link justify-center no-underline">
        <span aria-hidden="true" className="font-read text-lg">
          Aa
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="judul-tampilan"
        className="m-auto w-[min(92vw,24rem)] border border-ink bg-bg p-6 text-ink backdrop:bg-black/50"
      >
        <h2 id="judul-tampilan" className="font-display text-3xl font-bold leading-none">
          Tampilan bacaan
        </h2>
        <fieldset className="mt-6">
          <legend className="font-semibold">Tema</legend>
          {THEMES.map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="theme"
                value={value}
                checked={prefs.theme === value}
                onChange={() => update({ theme: value })}
                className="size-5 accent-hue"
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="mt-4 block">
          <span className="font-semibold">Ukuran huruf: {prefs.fontSize}</span>
          <input
            type="range"
            {...FONT_SIZE}
            value={prefs.fontSize}
            onChange={(e) => update({ fontSize: Number(e.target.value) })}
            className="block h-11 w-full accent-hue"
          />
        </label>
        <label className="mt-2 block">
          <span className="font-semibold">Jarak baris: {prefs.lineHeight.toLocaleString('id-ID')}</span>
          <input
            type="range"
            {...LINE_HEIGHT}
            value={prefs.lineHeight}
            onChange={(e) => update({ lineHeight: Number(e.target.value) })}
            className="block h-11 w-full accent-hue"
          />
        </label>
        <button type="button" onClick={() => dialog.current?.close()} className="btn mt-6 w-full">
          Tutup
        </button>
      </dialog>
    </>
  );
}
