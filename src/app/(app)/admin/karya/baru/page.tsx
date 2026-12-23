import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { listTerms } from '@/lib/works';
import { WorkForm } from '../work-form';

export const metadata: Metadata = { title: 'Tambah karya' };

export default async function NewWorkPage() {
  await requireAdmin();
  const db = getDb();
  const names = (type: 'genre' | 'orang') => listTerms(db, type).map((t) => t.name);
  return (
    <>
      <PageHeader eyebrow="Tersimpan sebagai draf sampai diterbitkan" title="Tambah Karya" />
      <WorkForm genres={names('genre')} people={names('orang')} />
    </>
  );
}
