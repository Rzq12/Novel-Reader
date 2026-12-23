'use client';

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { Field } from '@/components/ui/bits';
import { savePassword, saveProfile, type FormState } from './actions';

const START: FormState = { errors: {}, savedAt: 0 };

export function ProfileForm({ displayName, email }: { displayName: string; email: string }) {
  const [{ errors, savedAt }, action, pending] = useActionState(saveProfile, START);
  // Dikirim sendiri supaya React tidak mengosongkan isian saat ada kolom yang salah.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  };
  return (
    <form action={action} onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Field name="displayName" label="Nama tampilan" error={errors.displayName}>
          <input
            id="displayName"
            name="displayName"
            autoComplete="nickname"
            required
            maxLength={60}
            defaultValue={displayName}
            aria-invalid={errors.displayName ? true : undefined}
            className="field"
          />
        </Field>
        <Field name="email" label="Email" error={errors.email}>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={200}
            defaultValue={email}
            aria-invalid={errors.email ? true : undefined}
            className="field"
          />
        </Field>
      </div>
      <Submit pending={pending} label="Simpan profil" done={savedAt > 0} />
    </form>
  );
}

export function PasswordForm() {
  const [{ errors, savedAt }, action, pending] = useActionState(savePassword, START);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (savedAt > 0) form.current?.reset();
  }, [savedAt]);
  return (
    <form ref={form} action={action} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Field name="current" label="Kata sandi saat ini" error={errors.current}>
          <input id="current" name="current" type="password" autoComplete="current-password" required maxLength={200} aria-invalid={errors.current ? true : undefined} className="field" />
        </Field>
        <Field name="password" label="Kata sandi baru" error={errors.password} help="Minimal 8 karakter. Perangkat lain akan keluar.">
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} aria-invalid={errors.password ? true : undefined} className="field" />
        </Field>
      </div>
      <Submit pending={pending} label="Ganti kata sandi" done={savedAt > 0} />
    </form>
  );
}

function Submit({ pending, label, done }: { pending: boolean; label: string; done: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button type="submit" disabled={pending} className="btn">
        {pending ? 'Menyimpan...' : label}
      </button>
      <p role="status" className="font-semibold">
        {done && !pending ? 'Tersimpan.' : ''}
      </p>
    </div>
  );
}
