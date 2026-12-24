'use client';

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { MODEL_LIST_ID, ModelList } from '@/components/model-list';
import { Field } from '@/components/ui/bits';
import type { Settings } from '@/lib/settings';
import type { SettingsErrors } from '@/lib/settings-form';
import { submitSettings } from './actions';

export function AiForm({ settings }: { settings: Settings }) {
  const [{ errors, savedAt }, action, pending] = useActionState(submitSettings, { errors: {}, savedAt: 0 });
  const form = useRef<HTMLFormElement>(null);
  // Kolom yang salah bisa berada di luar layar, jadi fokus dipindahkan ke sana.
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus(), [errors]);
  // Dikirim sendiri supaya React tidak mengosongkan isian saat ada kolom yang salah.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    startTransition(() => action(values));
  };
  const field = (name: keyof SettingsErrors, help?: string) => ({
    id: name,
    name,
    className: 'field',
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': help || errors[name] ? `${name}-ket` : undefined,
  });

  return (
    <form ref={form} onSubmit={submit} noValidate aria-label="Pengaturan AI" className="flex flex-col gap-8">
      <Group title="Server AI">
        <Field name="baseUrl" label="Base URL" error={errors.baseUrl}>
          <input {...field('baseUrl')} type="url" inputMode="url" defaultValue={settings.baseUrl} />
        </Field>
        <Field
          name="apiKey"
          label="API key"
          error={errors.apiKey}
          help={settings.hasApiKey ? 'Sudah tersimpan. Isi hanya kalau ingin menggantinya.' : 'Belum diisi. Disimpan terenkripsi dan tidak ditampilkan lagi.'}
        >
          <input {...field('apiKey', 'ada')} type="password" autoComplete="off" />
        </Field>
        <ModelList reload={savedAt} />
        <Field name="mainModel" label="Model utama" error={errors.mainModel}>
          <input {...field('mainModel')} type="text" list={MODEL_LIST_ID} autoComplete="off" defaultValue={settings.mainModel ?? ''} />
        </Field>
        <Field name="backupModel" label="Model cadangan" error={errors.backupModel} help="Dipakai kalau model utama gagal tiga kali. Boleh kosong.">
          <input {...field('backupModel', 'ada')} type="text" list={MODEL_LIST_ID} autoComplete="off" defaultValue={settings.backupModel ?? ''} />
        </Field>
      </Group>

      <Group title="Pemakaian">
        <Field name="dailyLimit" label="Batas bab per hari" error={errors.dailyLimit} help="Direset pukul 00.00 WIB.">
          <input {...field('dailyLimit', 'ada')} type="number" inputMode="numeric" min={1} max={1000} defaultValue={settings.dailyLimit} />
        </Field>
        <Field name="windowSize" label="Bab yang disiapkan di depan" error={errors.windowSize} help="Jumlah bab setelah bab yang sedang dibaca.">
          <input {...field('windowSize', 'ada')} type="number" inputMode="numeric" min={0} max={20} defaultValue={settings.windowSize} />
        </Field>
        <label className="tap flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="autoAll" defaultChecked={settings.autoAll} />
          <span className="text-body">
            <strong className="font-semibold">Ambil dan terjemahkan semua bab otomatis.</strong>{' '}
            <span className="text-muted">
              Berlaku untuk karya yang izinnya membolehkan. Bab yang sedang dibuka tetap didahulukan, dan 10% batas harian disisakan untuknya.
            </span>
          </span>
        </label>
      </Group>

      <Group title="Gaya terjemahan">
        <Field name="style" label="Petunjuk untuk AI" error={errors.style} help="Berlaku untuk bab yang diterjemahkan setelah disimpan.">
          <textarea {...field('style', 'ada')} rows={8} defaultValue={settings.style} />
        </Field>
      </Group>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn">
          {pending ? 'Menyimpan...' : 'Simpan pengaturan'}
        </button>
        <p role="status" className="font-semibold">
          {Object.keys(errors).length > 0 ? 'Belum tersimpan. Periksa kolom yang diberi keterangan.' : savedAt > 0 && !pending ? 'Tersimpan.' : ''}
        </p>
      </div>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-12 gap-y-4 border-b border-line pb-8 md:grid-cols-[11rem_1fr]">
      <h2 className="font-display text-headline-md">{title}</h2>
      <div className="flex min-w-0 max-w-xl flex-col gap-4">{children}</div>
    </section>
  );
}
