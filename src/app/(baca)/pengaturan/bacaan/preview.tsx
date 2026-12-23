'use client';

import { SettingsPanel } from '@/components/reader/settings-panel';
import { usePrefs } from '@/components/use-prefs';
import { WIDTHS, type Prefs } from '@/lib/prefs';
import type { Hue } from '@/lib/theme';

/** Teks contoh buatan sendiri, bukan potongan karya. */
const SAMPLE = [
  'Hujan turun sejak sore dan belum menunjukkan tanda akan berhenti. Air menetes dari ujung atap, membentuk garis tipis di kaca jendela, lalu hilang di antara daun talas di halaman.',
  'Di meja, lampu baca menyala redup. Halaman yang terbuka terasa sedikit lembap, tetapi hurufnya tetap jelas. “Satu bab lagi,” gumamnya, walau jam dinding sudah lewat dari tengah malam.',
];

export function Preview({ prefs: initial, hue }: { prefs: Prefs; hue: Hue }) {
  const [prefs, update] = usePrefs(initial);
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 items-start gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-12">
      <section className="flex flex-col gap-8 rounded-md border border-line bg-elevated p-6 lg:col-span-5">
        <div className="flex flex-col gap-1 border-b border-line pb-4">
          <h1 className="font-display text-display-sm lg:text-headline-lg">Huruf dan Kertas</h1>
          <p className="text-body-sm text-muted">Atur tampilan teks saat membaca. Perubahan langsung tersimpan di akunmu.</p>
        </div>
        <SettingsPanel prefs={prefs} update={update} />
      </section>
      <section aria-label="Contoh tampilan" data-hue={hue} className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-12 lg:col-span-7">
        <span className="eyebrow">Contoh tampilan</span>
        <div className="flex flex-col gap-6 overflow-hidden rounded-md border border-line bg-elevated p-6 sm:p-8 lg:p-12">
          <div className="flex items-baseline gap-4 border-b border-line pb-4">
            <span className="font-display text-headline-lg tabular-nums text-hue">14</span>
            <h2 className="font-display text-headline-md">Satu Bab Lagi</h2>
          </div>
          <div
            style={{ fontSize: prefs.fontSize, lineHeight: prefs.lineHeight, maxWidth: WIDTHS[prefs.width] }}
            className={`flex flex-col gap-6 text-pretty ${prefs.font === 'sofia' ? 'font-ui' : 'font-read'} ${prefs.justify ? 'hyphens-auto text-justify' : ''}`}
          >
            {SAMPLE.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
