import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/guard';

/** Alamat lama halaman uji model. */
export default async function OldModelTestPage() {
  await requireAdmin();
  redirect('/admin/ai/uji');
}
