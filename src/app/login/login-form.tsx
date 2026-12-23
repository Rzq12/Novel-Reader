'use client';

import { useActionState } from 'react';
import { login } from './actions';

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-10 flex flex-col gap-4">
      <div>
        <label htmlFor="password" className="mb-2 block font-semibold">
          Kata sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-describedby={error ? 'login-error' : undefined}
          className="field"
        />
      </div>
      <p id="login-error" role="alert" className="min-h-6">
        {error}
      </p>
      <button type="submit" disabled={pending} className="btn">
        {pending ? 'Memeriksa...' : 'Masuk'}
      </button>
    </form>
  );
}
