import type { Metadata } from 'next';
import Link from 'next/link';
import { Notices } from '@/components/notices';
import { Empty, PageHeader } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { testableChapters } from '@/lib/model-test';
import { getSettings } from '@/lib/settings';
import { TestForm } from './test-form';

export const metadata: Metadata = { title: 'Bandingkan model' };

export default async function ModelTestPage() {
  await requireAdmin();
  const db = getDb();
  const chapters = testableChapters(db);
  const { mainModel, backupModel } = getSettings(db);
  return (
    <>
      <PageHeader eyebrow="Pengaturan AI" title="Bandingkan Model" />
      <Notices />
      <p className="max-w-prose text-body text-muted">
        Satu bab diterjemahkan oleh beberapa model, lalu hasilnya dibandingkan per paragraf. Tiap model memotong satu bab dari batas harian, dan
        terjemahan bab yang sudah ada tidak berubah.
      </p>
      {chapters.length > 0 ? (
        <TestForm chapters={chapters} models={[mainModel, backupModel].filter((m): m is string => m !== null)} />
      ) : (
        <Empty
          icon="translate"
          title="Belum ada bab yang bisa dipakai"
          action={
            <Link href="/admin/karya" className="btn">
              Buka daftar karya
            </Link>
          }
        >
          Bab yang diuji harus punya teks asli, dan izin menerjemahkan karyanya sudah dicatat.
        </Empty>
      )}
    </>
  );
}
