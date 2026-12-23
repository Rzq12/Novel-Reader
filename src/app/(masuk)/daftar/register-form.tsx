'use client';

import { useActionState } from 'react';
import { Field } from '@/components/ui/bits';
import { register } from './actions';

const FIELDS = [
  { name: 'username', label: 'Nama pengguna', help: 'Huruf kecil, angka, titik, atau garis. Dipakai untuk masuk.', autoComplete: 'username', max: 30, required: true },
  { name: 'displayName', label: 'Nama tampilan', autoComplete: 'nickname', max: 60, required: true },
  { name: 'email', label: 'Email (boleh kosong)', autoComplete: 'email', max: 200, required: false },
  { name: 'password', label: 'Kata sandi', help: 'Minimal 8 karakter.', autoComplete: 'new-password', max: 200, required: true },
] as const;

export function RegisterForm() {
  const [{ errors, values }, action, pending] = useActionState(register, { errors: {}, values: {} });
  return (
    <form action={action} className="flex flex-col gap-4">
      {FIELDS.map((field) => {
        const { name, label, autoComplete, max, required } = field;
        const help = 'help' in field ? field.help : undefined;
        return (
          <Field key={name} name={name} label={label} help={help} error={errors[name]}>
            <input
              id={name}
              name={name}
              type={name === 'password' ? 'password' : name === 'email' ? 'email' : 'text'}
              autoComplete={autoComplete}
              autoCapitalize={name === 'username' ? 'none' : undefined}
              spellCheck={false}
              required={required}
              maxLength={max}
              defaultValue={values[name]}
              aria-invalid={errors[name] ? true : undefined}
              aria-describedby={help || errors[name] ? `${name}-ket` : undefined}
              className="field"
            />
          </Field>
        );
      })}
      <p role="alert" className="min-h-6 font-semibold text-danger">
        {errors['']}
      </p>
      <button type="submit" disabled={pending} className="btn">
        {pending ? 'Membuat akun...' : 'Buat akun'}
      </button>
    </form>
  );
}
