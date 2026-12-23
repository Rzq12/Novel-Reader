'use client';

import type { ReactNode } from 'react';
import type { Kind } from '@/lib/db/schema';
import { FONT_SIZE, type ComicMode, type Prefs, type ReadingFont, type ReadingWidth, type Theme } from '@/lib/prefs';
import { Icon } from '../ui/icon';

const THEMES: { value: Theme; label: string; skin: string }[] = [
  { value: 'light', label: 'Sage Paper', skin: 'bg-[#F3F5F2] text-[#1A201D]' },
  { value: 'dark', label: 'Night Ink', skin: 'bg-[#12171A] text-[#D6DCD8]' },
];
const FONTS: { value: ReadingFont; label: string; note: string; face: string }[] = [
  { value: 'literata', label: 'Literata', note: 'Huruf buku', face: 'font-read' },
  { value: 'sofia', label: 'Sofia Sans', note: 'Huruf bersih', face: 'font-ui' },
];
const LEADING = [1.5, 1.7, 1.9];
const WIDTH: [ReadingWidth, string][] = [
  ['sempit', 'Sempit'],
  ['sedang', 'Sedang'],
  ['lebar', 'Lebar'],
];
const MODES: [ComicMode, string][] = [
  ['gulir', 'Gulir ke bawah'],
  ['halaman', 'Per halaman'],
];
const decimal = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });

interface Props {
  prefs: Prefs;
  update: (patch: Partial<Prefs>) => void;
  /** Hanya pengaturan untuk jenis bacaan ini. Tanpa isi, semuanya ditampilkan. */
  kind?: Kind;
}

/** Pengaturan baca. Dipakai di dialog halaman baca dan di halaman pengaturan bacaan. */
export function SettingsPanel({ prefs, update, kind }: Props) {
  const small = 'tap rounded-sm border border-outline bg-bg py-1 text-label text-muted outline-offset-1 aria-pressed:border-primary aria-pressed:bg-soft aria-pressed:text-on-soft aria-pressed:ring-1 aria-pressed:ring-primary';
  const choice = <T,>(options: [T, string][], value: T, set: (value: T) => void) =>
    options.map(([option, label]) => (
      <button key={label} type="button" aria-pressed={value === option} onClick={() => set(option)} className={small}>
        {label}
      </button>
    ));
  return (
    <div className="flex flex-col gap-8">
      <Group label="Tema baca" extra={prefs.theme === 'system' ? 'Ikut perangkat' : undefined}>
        <div className="grid grid-cols-2 gap-2">
          {THEMES.map(({ value, label, skin }) => (
            <button
              key={value}
              type="button"
              aria-pressed={prefs.theme === value}
              onClick={() => update({ theme: value })}
              className={`flex items-center justify-center gap-1 rounded-sm border border-outline p-4 text-label-lg aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary ${skin}`}
            >
              <Icon name={value === 'light' ? 'light_mode' : 'dark_mode'} />
              {label}
            </button>
          ))}
        </div>
      </Group>
      {kind !== 'komik' && (
        <>
          <Group label="Jenis huruf">
            <div className="grid grid-cols-2 gap-2">
              {FONTS.map(({ value, label, note, face }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={prefs.font === value}
                  onClick={() => update({ font: value })}
                  className="rounded-sm border border-outline bg-bg p-2 text-left hover:bg-surface aria-pressed:border-primary aria-pressed:bg-elevated aria-pressed:ring-1 aria-pressed:ring-primary"
                >
                  <span className={`block text-title ${face}`}>{label}</span>
                  <span className="block text-body-sm text-muted">{note}</span>
                </button>
              ))}
            </div>
          </Group>
          <Group label="Ukuran huruf" extra={`${prefs.fontSize}px`}>
            <input
              type="range"
              {...FONT_SIZE}
              aria-label="Ukuran huruf"
              value={prefs.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
              className="tap w-full"
            />
            <div aria-hidden="true" className="flex justify-between text-body-sm tabular-nums text-muted">
              <span>16px</span>
              <span>21px</span>
              <span>26px</span>
            </div>
          </Group>
          <Group label="Jarak baris" extra={decimal(prefs.lineHeight)}>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              {choice(
                LEADING.map((n): [number, string] => [n, decimal(n)]),
                prefs.lineHeight,
                (lineHeight) => update({ lineHeight }),
              )}
            </div>
          </Group>
          <Group label="Lebar kolom">
            <div className="grid grid-cols-3 gap-2">{choice(WIDTH, prefs.width, (width) => update({ width }))}</div>
          </Group>
        </>
      )}
      {kind !== 'novel' && (
        <Group label="Cara baca komik">
          <div className="grid grid-cols-2 gap-2">{choice(MODES, prefs.comicMode, (comicMode) => update({ comicMode }))}</div>
        </Group>
      )}
      <div className="flex flex-col gap-4 border-t border-line pt-4">
        {kind !== 'komik' && <Check label="Rata kanan kiri" checked={prefs.justify} onChange={(justify) => update({ justify })} />}
        <Check label="Garis kemajuan di bawah bilah atas" checked={prefs.hairline} onChange={(hairline) => update({ hairline })} />
      </div>
    </div>
  );
}

function Group({ label, extra, children }: { label: string; extra?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <span className="eyebrow">{label}</span>
        {extra && <span className="text-label-lg tabular-nums text-primary">{extra}</span>}
      </div>
      {children}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="tap flex cursor-pointer items-center justify-between gap-4 text-body">
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
