import type { Metadata } from 'next';
import Link from 'next/link';
import { AppHeader } from '@/components/app-header';
import { Notices } from '@/components/notices';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { testableChapters } from '@/lib/model-test';
import { getSettings } from '@/lib/settings';
import { TestForm } from './test-form';

export const metadata: Metadata = { title: 'Bandingkan model' };

export default async function ModelTestPage() {
  await requireSession();
  const db = getDb();
  const chapters = testableChapters(db);
  const { mainModel, backupModel } = getSettings(db);
  return (
    <>
      <AppHeader current={null} />
      <main className="pb-24 pt-4">
        <Notices />
        <div className="mx-auto max-w-3xl px-4 pt-4">
          <h1 className="font-display text-5xl font-extrabold leading-none">Bandingkan model</h1>
          <p className="mt-4 max-w-prose">
            Satu bab diterjemahkan oleh beberapa model, lalu hasilnya dibandingkan per paragraf. Tiap model memotong satu bab dari batas
            harian, dan terjemahan bab yang sudah ada tidak berubah.
          </p>
          {chapters.length > 0 ? (
            <TestForm chapters={chapters} models={[mainModel, backupModel].filter((m): m is string => m !== null)} />
          ) : (
            <div className="mt-8">
              <p>Belum ada bab yang bisa dipakai. Buka satu bab dulu supaya teks Inggrisnya diambil.</p>
              <Link href="/" className="btn mt-4">
                Buka rak buku
              </Link>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
