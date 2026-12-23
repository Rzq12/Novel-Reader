import type { Metadata } from 'next';
import { Badge } from '@/components/admin/bits';
import { ConfirmForm } from '@/components/forms/confirm-form';
import { PageHeader, Panel } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { listUsers, OWNER_ID, registrationOpen } from '@/lib/auth/users';
import { getDb } from '@/lib/db/client';
import { count, date } from '@/lib/labels';
import { changeAccess, changeRegistration } from './actions';

export const metadata: Metadata = { title: 'Pengguna' };

export default async function UsersPage() {
  const me = await requireAdmin();
  const db = getDb();
  const users = listUsers(db);
  const open = registrationOpen(db);
  return (
    <>
      <PageHeader eyebrow={`${count(users.length)} akun`} title="Pengguna" />
      <Panel
        action={
          <form action={changeRegistration}>
            <input type="hidden" name="open" value={open ? '0' : '1'} />
            <button type="submit" className="btn-alt">
              {open ? 'Tutup pendaftaran' : 'Buka pendaftaran'}
            </button>
          </form>
        }
      >
        {open ? 'Pendaftaran terbuka. Siapa pun yang tahu alamat situs ini bisa membuat akun pembaca.' : 'Pendaftaran ditutup. Akun baru tidak bisa dibuat.'}
      </Panel>
      <ul className="divide-y divide-line border-y border-line">
        {users.map((user) => {
          const fixed = user.id === OWNER_ID || user.id === me.id;
          const admin = user.role === 'admin';
          return (
            <li key={user.id} className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="break-words text-title">{user.displayName}</span>
                  <Badge tone={admin ? 'baik' : 'biasa'}>{user.id === OWNER_ID ? 'Pemilik' : admin ? 'Admin' : 'Pembaca'}</Badge>
                  {user.disabled && <Badge tone="awas">Dinonaktifkan</Badge>}
                </span>
                <span className="break-words text-body-sm tabular-nums text-muted">
                  {user.username}
                  {user.email && ` · ${user.email}`} · bergabung {date(user.createdAt)} · {count(user.reading)} karya dibaca
                </span>
              </div>
              {!fixed && (
                <div className="flex shrink-0 flex-wrap gap-2">
                  <ConfirmForm
                    action={changeAccess}
                    fields={{ id: user.id, role: admin ? 'pembaca' : 'admin' }}
                    trigger={admin ? 'Jadikan pembaca' : 'Jadikan admin'}
                    triggerClass="btn-alt"
                    title={admin ? `Cabut hak admin ${user.displayName}?` : `Jadikan ${user.displayName} admin?`}
                    confirm={admin ? 'Cabut hak admin' : 'Jadikan admin'}
                  >
                    {admin
                      ? 'Akun ini tidak bisa lagi membuka halaman Kelola.'
                      : 'Admin bisa mengubah dan menghapus karya, mengelola pengguna, dan memakai kuota AI.'}
                  </ConfirmForm>
                  <ConfirmForm
                    action={changeAccess}
                    fields={{ id: user.id, disabled: user.disabled ? '0' : '1' }}
                    trigger={user.disabled ? 'Aktifkan' : 'Nonaktifkan'}
                    triggerClass={user.disabled ? 'btn-alt' : 'btn-danger'}
                    title={user.disabled ? `Aktifkan ${user.displayName}?` : `Nonaktifkan ${user.displayName}?`}
                    confirm={user.disabled ? 'Aktifkan akun' : 'Nonaktifkan akun'}
                  >
                    {user.disabled ? 'Akun ini bisa masuk lagi.' : 'Semua perangkatnya langsung keluar dan akun ini tidak bisa masuk. Riwayat bacanya disimpan.'}
                  </ConfirmForm>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
