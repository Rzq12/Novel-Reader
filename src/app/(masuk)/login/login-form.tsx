'use client';

import { useActionState } from 'react';
import { Field } from '@/components/ui/bits';
import { login } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field name="username" label="Nama pengguna atau email">
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={200}
          defaultValue={state?.username}
          className="field"
        />
      </Field>
      <Field name="password" label="Kata sandi">
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          aria-describedby={state ? 'login-error' : undefined}
          className="field"
        />
      </Field>
      <p id="login-error" role="alert" className="min-h-6 font-semibold text-danger">
        {state?.error}
      </p>
      <button type="submit" disabled={pending} className="btn">
        {pending ? 'Memeriksa...' : 'Masuk'}
      </button>
    </form>
  );
}
