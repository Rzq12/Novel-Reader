import type { Metadata } from 'next';
import Link from 'next/link';
import { Notices } from '@/components/notices';
import { PageHeader } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { usedToday } from '@/lib/jobs/quota';
import { getSettings } from '@/lib/settings';
import { AiForm } from './ai-form';

export const metadata: Metadata = { title: 'Pengaturan AI' };

export default async function AiSettingsPage() {
  await requireAdmin();
  const db = getDb();
  const settings = getSettings(db);
  return (
    <>
      <PageHeader eyebrow={`Hari ini terpakai ${usedToday(db, new Date())} dari ${settings.dailyLimit} bab`} title="Pengaturan AI">
        <Link href="/admin/ai/uji" className="btn-alt">
          Bandingkan hasil beberapa model
        </Link>
      </PageHeader>
      <Notices inSettings />
      <AiForm settings={settings} />
    </>
  );
}
