import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '@/components/shell/auth-frame';
import { registrationOpen } from '@/lib/auth/users';
import { getDb } from '@/lib/db/client';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Masuk' };
export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return (
    <AuthFrame title="Masuk" hue="lumut">
      <LoginForm />
      {registrationOpen(getDb()) && (
        <p className="border-t border-line pt-4 text-body text-muted">
          Belum punya akun?{' '}
          <Link href="/daftar" className="link text-body">
            Daftar
          </Link>
        </p>
      )}
    </AuthFrame>
  );
}
