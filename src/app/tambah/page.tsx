import type { Metadata } from 'next';
import { AppHeader } from '@/components/app-header';
import { requireSession } from '@/lib/auth/guard';
import { AddForm } from './add-form';

export const metadata: Metadata = { title: 'Tambah novel' };

export default async function AddPage() {
  await requireSession();
  return (
    <>
      <AppHeader current="/tambah" />
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-8">
        <h1 className="font-display text-5xl font-extrabold leading-none">Tambah novel</h1>
        <AddForm />
      </main>
    </>
  );
}
