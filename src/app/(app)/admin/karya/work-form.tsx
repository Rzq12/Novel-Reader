'use client';

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CoverPicker } from '@/components/admin/cover-picker';
import { Card } from '@/components/admin/bits';
import { Field } from '@/components/ui/bits';
import { KIND, LANGUAGES, STATUS } from '@/lib/labels';
import { RIGHTS } from '@/lib/rights';
import { HUE_NAMES, type Hue } from '@/lib/theme';
import type { EditableWork, WorkInput } from '@/lib/works';
import { submitWork } from './actions';

type Name = keyof WorkInput;
const EMPTY = { kind: 'novel', language: 'en', rights: 'belum_diverifikasi' } as Partial<Record<Name, string>>;

/** Formulir tambah dan ubah karya. Hanya judul dan jenis yang wajib diisi. */
export function WorkForm({ work, genres, people }: { work?: EditableWork; genres: string[]; people: string[] }) {
  const [{ errors, savedAt }, action, pending] = useActionState(submitWork, { errors: {}, savedAt: 0 });
  const form = useRef<HTMLFormElement>(null);
  const start: Partial<Record<Name, string>> = work ?? EMPTY;
  const [hue, setHue] = useState((start.hue ?? '') as Hue | '');
  const [rights, setRights] = useState(start.rights as keyof typeof RIGHTS);
  // Kolom yang salah bisa berada di luar layar, jadi fokus dipindahkan ke sana.
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus(), [errors]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    startTransition(() => action(values));
  };
  const props = (name: Name, help?: string) => ({
    id: name,
    name,
    defaultValue: start[name] ?? '',
    className: 'field',
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': help || errors[name] ? `${name}-ket` : undefined,
  });
  const field = (name: Name, label: string, input: (p: ReturnType<typeof props>) => ReactNode, help?: string) => (
    <Field name={name} label={label} error={errors[name]} help={help}>
      {input(props(name, help))}
    </Field>
  );
  const options = (list: Record<string, string>) =>
    Object.entries(list).map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ));
  const { content, readers } = RIGHTS[rights];

  return (
    <form ref={form} onSubmit={submit} noValidate aria-label="Data karya" className="flex min-w-0 flex-col gap-6">
      {work && <input type="hidden" name="id" value={work.id} />}
      <Card id="utama" title="Data Utama">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[160px_1fr]">
          <CoverPicker value={start.cover ?? ''} hue={hue || 'lumut'} error={errors.cover} />
          <div className="flex min-w-0 flex-col gap-4">
            {field('title', 'Judul', (p) => <input {...p} required maxLength={300} />)}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {field('kind', 'Jenis', (p) => <select {...p}>{options(KIND)}</select>)}
              {field('status', 'Status', (p) => (
                <select {...p}>
                  <option value="">Tidak diketahui</option>
                  {options(STATUS)}
                </select>
              ))}
            </div>
            {field('titleAlt', 'Judul lain', (p) => <input {...p} maxLength={500} />)}
            {field('titleOriginal', 'Judul asli', (p) => <input {...p} maxLength={300} />)}
          </div>
        </div>
        {field('synopsis', 'Sinopsis', (p) => <textarea {...p} rows={6} maxLength={10_000} />)}
      </Card>

      <Card id="rincian" title="Rincian">
        <p className="text-body text-muted">Kosongkan yang tidak diketahui. Kolom kosong tidak ditampilkan ke pembaca.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {field('authors', 'Penulis', (p) => <input {...p} list="orang" />, 'Pisahkan dengan koma.')}
          {field('artists', 'Ilustrator', (p) => <input {...p} list="orang" />, 'Pisahkan dengan koma.')}
          {field('genres', 'Genre', (p) => <input {...p} list="genre" />, 'Pisahkan dengan koma.')}
          {field('tags', 'Tag', (p) => <input {...p} />, 'Pisahkan dengan koma.')}
          {field('publisher', 'Penerbit', (p) => <input {...p} maxLength={200} />)}
          {field('releaseYear', 'Tahun rilis', (p) => <input {...p} inputMode="numeric" maxLength={4} />)}
          {field('language', 'Bahasa naskah', (p) => <select {...p}>{options(LANGUAGES)}</select>, 'Naskah berbahasa Indonesia tidak diterjemahkan.')}
          <Field name="hue" label="Warna karya" error={errors.hue} help="Dipakai untuk aksen dan sampul bawaan.">
            <select id="hue" name="hue" value={hue} onChange={(e) => setHue(e.target.value as Hue)} className="field">
              <option value="">Pilih otomatis</option>
              {HUE_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name[0]!.toUpperCase() + name.slice(1)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <datalist id="genre">
          {genres.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <datalist id="orang">
          {people.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </Card>

      <Card id="izin" title="Sumber dan Izin">
        <p className="text-body text-muted">
          Status izin menentukan apakah isi bab, gambar, dan terjemahan boleh disimpan, dan siapa yang bisa membacanya. Bisa dibuka orang banyak
          tidak berarti boleh disalin.
        </p>
        {field('sourceUrl', 'Tautan sumber resmi', (p) => <input {...p} type="url" inputMode="url" maxLength={500} />, 'Ditampilkan sebagai tautan menuju sumber asli.')}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label">Status izin</legend>
          {Object.entries(RIGHTS).map(([value, { label, help }]) => (
            <label key={value} className="tap flex cursor-pointer items-start gap-3">
              <input
                type="radio"
                name="rights"
                value={value}
                checked={rights === value}
                onChange={() => setRights(value as keyof typeof RIGHTS)}
                className="mt-0.5 size-[18px] shrink-0"
              />
              <span className="text-body">
                <strong className="font-semibold">{label}.</strong> <span className="text-muted">{help}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {field(
          'rightsNote',
          'Dasar izin',
          (p) => <textarea {...p} rows={3} maxLength={2000} />,
          'Nama pemegang hak, tanggal persetujuan, dan batasannya. Hanya terlihat oleh admin.',
        )}
        {field('license', 'Lisensi yang ditampilkan', (p) => <input {...p} maxLength={300} />, 'Misalnya CC BY 4.0 atau “Diterbitkan atas izin penulis”.')}
        {/* Bacaan pribadi sudah mencakup terjemahan, jadi tidak ada yang perlu dicentang. */}
        {(readers || !content) && (
          <label className="tap flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              name="allowTranslation"
              defaultChecked={start.allowTranslation === 'on'}
              disabled={!content}
              aria-invalid={errors.allowTranslation ? true : undefined}
            />
            <span className="text-body">
              <strong className="font-semibold">Boleh diterjemahkan ke Bahasa Indonesia.</strong>{' '}
              <span className="text-muted">Centang hanya kalau izinnya juga mencakup terjemahan.</span>
              {errors.allowTranslation && <span className="block font-semibold text-danger">{errors.allowTranslation}</span>}
            </span>
          </label>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn">
          {pending ? 'Menyimpan...' : work ? 'Simpan perubahan' : 'Simpan dan tambah bab'}
        </button>
        <p role="status" className="font-semibold">
          {Object.keys(errors).length > 0
            ? 'Belum tersimpan. Periksa kolom yang diberi keterangan.'
            : savedAt > 0 && !pending
              ? 'Tersimpan.'
              : ''}
        </p>
      </div>
    </form>
  );
}
