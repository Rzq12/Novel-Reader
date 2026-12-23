import type { Metadata } from 'next';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Masuk' };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-4">
      <h1 className="font-display text-6xl font-extrabold leading-none">Novel Saya</h1>
      <LoginForm />
    </main>
  );
}
