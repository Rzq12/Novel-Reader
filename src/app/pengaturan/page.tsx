import type { Metadata } from 'next';
import Link from 'next/link';
import { AppHeader } from '@/components/app-header';
import { Notices } from '@/components/notices';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { usedToday } from '@/lib/jobs/quota';
import { getSettings } from '@/lib/settings';
import { SettingsForm } from './settings-form';

export const metadata: Metadata = { title: 'Pengaturan' };

export default async function SettingsPage() {
  await requireSession();
  const db = getDb();
  const settings = getSettings(db);
  return (
    <>
      <AppHeader current="/pengaturan" />
      <main className="pb-24 pt-4">
        <Notices inSettings />
        <div className="mx-auto max-w-3xl px-4 pt-4">
          <h1 className="font-display text-5xl font-extrabold leading-none">Pengaturan</h1>
          <p className="mt-4">
            Hari ini terpakai {usedToday(db, new Date())} dari {settings.dailyLimit} bab.
          </p>
          <Link href="/pengaturan/uji" className="link">
            Bandingkan hasil beberapa model
          </Link>
          <SettingsForm settings={settings} />
        </div>
      </main>
    </>
  );
}
