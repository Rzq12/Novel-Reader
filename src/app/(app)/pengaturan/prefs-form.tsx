'use client';

import Link from 'next/link';
import { useState } from 'react';
import { request } from '@/components/reader/request';
import { usePrefs } from '@/components/use-prefs';
import { Icon } from '@/components/ui/icon';
import type { Prefs, Theme } from '@/lib/prefs';

const THEMES: { value: Theme; title: string; note: string; skin: string }[] = [
  { value: 'light', title: 'Sage Paper (terang)', note: 'Untuk siang hari', skin: 'bg-[#FAFBF9] text-[#1A201D]' },
  { value: 'dark', title: 'Night Ink (gelap)', note: 'Lembut untuk malam hari', skin: 'bg-[#12171A] text-[#D6DCD8]' },
  { value: 'system', title: 'Ikuti perangkat', note: 'Berganti sesuai perangkatmu', skin: 'bg-surface text-ink' },
];
const TOGGLES: { key: 'restore' | 'accent' | 'keyboard'; title: string; note: string }[] = [
  { key: 'restore', title: 'Ingat posisi gulir', note: 'Bab dibuka lagi tepat di paragraf terakhir yang dibaca' },
  { key: 'accent', title: 'Warna aksen mengikuti karya', note: 'Warna tiap karya dipakai di halaman, tombol, dan garis kemajuannya' },
  { key: 'keyboard', title: 'Pindah bab dengan papan ketik', note: 'Panah kiri dan kanan membuka bab sebelumnya dan berikutnya' },
];

export function PrefsForm({ prefs: initial, heading, section }: { prefs: Prefs; heading: string; section: string }) {
  const [prefs, update] = usePrefs(initial);
  return (
    <>
      <section aria-labelledby="tampilan" className={section}>
        <h2 id="tampilan" className={heading}>
          Tampilan
        </h2>
        <div role="group" aria-labelledby="tampilan" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {THEMES.map(({ value, title, note, skin }) => (
            <button
              key={value}
              type="button"
              aria-pressed={prefs.theme === value}
              onClick={() => update({ theme: value })}
              className={`flex flex-col gap-1 rounded-sm p-4 text-left outline-offset-2 ${skin} border border-outline aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary`}
            >
              <span className="flex w-full items-center justify-between gap-2 text-title">
                {title}
                {prefs.theme === value && <Icon name="check" />}
              </span>
              <span className="text-body-sm opacity-75">{note}</span>
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="pilihan" className={section}>
        <h2 id="pilihan" className={heading}>
          Pilihan Baca
        </h2>
        <div className="divide-y divide-line border-y border-line">
          {TOGGLES.map(({ key, title, note }) => (
            <label key={key} className="flex cursor-pointer items-center justify-between gap-6 py-4">
              <span className="flex min-w-0 flex-col">
                <span className="text-title">{title}</span>
                <span className="text-body-sm text-muted">{note}</span>
              </span>
              <input type="checkbox" checked={prefs[key]} onChange={(e) => update({ [key]: e.target.checked })} />
            </label>
          ))}
          <Link href="/pengaturan/bacaan" className="flex items-center justify-between gap-6 py-4 hover:text-primary">
            <span className="flex min-w-0 flex-col">
              <span className="text-title">Huruf dan kertas</span>
              <span className="text-body-sm text-muted">Jenis huruf, ukuran, jarak baris, dan lebar kolom</span>
            </span>
            <Icon name="chevron_right" size={20} />
          </Link>
        </div>
      </section>
    </>
  );
}

/** Mengosongkan salinan gambar dan data yang disimpan peramban. Akun dan bacaan tidak tersentuh. */
export function ResetCache() {
  const [state, setState] = useState<'siap' | 'jalan' | 'gagal'>('siap');
  const reset = async () => {
    setState('jalan');
    try {
      await request('/api/cache');
      window.location.reload();
    } catch {
      setState('gagal');
    }
  };
  return (
    <button type="button" onClick={() => void reset()} disabled={state === 'jalan'} className="btn-danger px-4">
      {state === 'jalan' ? 'Mengosongkan...' : state === 'gagal' ? 'Gagal, coba lagi' : 'Kosongkan cache perangkat'}
    </button>
  );
}
