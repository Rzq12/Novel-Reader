import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '@/components/shell/auth-frame';
import { registrationOpen } from '@/lib/auth/users';
import { getDb } from '@/lib/db/client';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Daftar' };
export const dynamic = 'force-dynamic';

export default function RegisterPage() {
  return (
    <AuthFrame title="Buat akun" hue="nila">
      {registrationOpen(getDb()) ? <RegisterForm /> : <p>Pendaftaran sedang ditutup. Minta akun kepada admin.</p>}
      <p className="border-t border-line pt-4 text-body text-muted">
        Sudah punya akun?{' '}
        <Link href="/login" className="link text-body">
          Masuk
        </Link>
      </p>
    </AuthFrame>
  );
}
