import { requireSession } from '@/lib/auth/guard';

export default async function ShelfPage() {
  await requireSession();
  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="font-display text-4xl font-bold">Novel Saya</h1>
    </main>
  );
}
