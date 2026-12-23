import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/guard';

/** Alamat lama halaman tambah novel. */
export default async function OldAddPage() {
  await requireAdmin();
  redirect('/admin/impor');
}
