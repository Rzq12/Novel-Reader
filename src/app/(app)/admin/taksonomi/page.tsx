import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/components/admin/action-form';
import { ConfirmForm } from '@/components/forms/confirm-form';
import { PageHeader } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { count } from '@/lib/labels';
import { listTerms, type Taxonomy } from '@/lib/works';
import { createTerm, removeTerm, updateTerm } from './actions';

export const metadata: Metadata = { title: 'Genre dan orang' };

const TYPES: Record<Taxonomy, string> = { genre: 'Genre', tag: 'Tag', orang: 'Penulis dan ilustrator' };

export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<{ jenis?: string }> }) {
  await requireAdmin();
  const { jenis } = await searchParams;
  const type = jenis && jenis in TYPES ? (jenis as Taxonomy) : 'genre';
  const terms = listTerms(getDb(), type);
  return (
    <>
      <PageHeader eyebrow={`${count(terms.length)} entri`} title="Genre dan Orang" />
      <nav aria-label="Jenis entri" className="flex flex-wrap gap-2">
        {Object.entries(TYPES).map(([value, label]) => (
          <Link key={value} href={`/admin/taksonomi?jenis=${value}`} aria-current={value === type ? 'true' : undefined} className="chip">
            {label}
          </Link>
        ))}
      </nav>
      <ActionForm key={type} action={createTerm} clear label={`Tambah ${TYPES[type]}`}>
        <input type="hidden" name="type" value={type} />
        <input name="name" required maxLength={80} aria-label="Nama baru" placeholder="Nama baru" className="field w-64" />
        <button type="submit" className="btn">
          <Icon name="add" />
          Tambah
        </button>
      </ActionForm>
      <p className="text-body-sm text-muted">Mengganti nama menjadi nama yang sudah ada akan menggabungkan keduanya.</p>
      {terms.length === 0 ? (
        <p className="text-muted">Belum ada entri.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {terms.map((term) => (
            <li key={`${type}-${term.id}`} className="flex flex-wrap items-center justify-between gap-4 py-3">
              <ActionForm action={updateTerm} label={`Ubah ${term.name}`}>
                <input type="hidden" name="type" value={type} />
                <input type="hidden" name="id" value={term.id} />
                <input name="name" required maxLength={80} aria-label={`Nama ${term.name}`} defaultValue={term.name} className="field w-56" />
                <button type="submit" className="btn-alt px-4">
                  Simpan
                </button>
              </ActionForm>
              <span className="flex items-center gap-4">
                <span className="text-body-sm tabular-nums text-muted">{count(term.used)} karya</span>
                <ConfirmForm
                  action={removeTerm}
                  fields={{ type, id: term.id }}
                  trigger={<Icon name="delete" />}
                  triggerLabel={`Hapus ${term.name}`}
                  triggerClass="icon-btn hover:text-danger"
                  title={`Hapus “${term.name}”?`}
                  confirm="Hapus"
                >
                  {term.used > 0 ? `Entri ini dilepas dari ${term.used} karya. Karyanya sendiri tidak berubah.` : 'Entri ini belum dipakai karya mana pun.'}
                </ConfirmForm>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
