import type { Metadata } from 'next';
import Link from 'next/link';
import { logout } from '@/app/actions';
import { PageBody } from '@/components/shell/app-shell';
import { PageHeader } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireSession } from '@/lib/auth/guard';
import { currentPrefs } from '@/lib/prefs-store';
import { PasswordForm, ProfileForm } from './account-forms';
import { PrefsForm, ResetCache } from './prefs-form';

export const metadata: Metadata = { title: 'Pengaturan' };

export default async function SettingsPage() {
  const user = await requireSession();
  const heading = 'font-display text-headline-md';
  const section = 'flex flex-col gap-4 border-b border-line pb-8';
  return (
    <PageBody width="sempit">
      <PageHeader eyebrow={`Akun ${user.username}`} title="Pengaturan" />
      <section aria-labelledby="profil" className={section}>
        <h2 id="profil" className={heading}>
          Profil
        </h2>
        <ProfileForm displayName={user.displayName} email={user.email ?? ''} />
      </section>
      <PrefsForm prefs={await currentPrefs()} heading={heading} section={section} />
      <section aria-labelledby="keamanan" className={section}>
        <h2 id="keamanan" className={heading}>
          Kata Sandi
        </h2>
        <PasswordForm />
      </section>
      <section aria-labelledby="data" className="flex flex-col gap-4">
        <h2 id="data" className={heading}>
          Data
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-line bg-elevated p-6">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-title">Arsip baca dan penanda</span>
            <span className="text-body-sm text-muted">Unduh pustaka, posisi baca, penanda, dan riwayatmu sebagai JSON.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="/api/arsip" download className="btn-alt bg-bg px-4">
              <Icon name="download" />
              Unduh arsip
            </a>
            <ResetCache />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action={logout}>
            <button type="submit" className="btn-alt">
              <Icon name="logout" />
              Keluar dari akun
            </button>
          </form>
          {user.role === 'admin' && (
            <Link href="/admin" className="btn-alt">
              <Icon name="shield_person" />
              Kelola konten
            </Link>
          )}
        </div>
      </section>
    </PageBody>
  );
}
