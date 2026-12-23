import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/admin/action-form';
import { PageHeader } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import type { TermKind } from '@/lib/db/schema';
import { listGlossary } from '@/lib/glossary';
import { count } from '@/lib/labels';
import { getEditableWork } from '@/lib/works';
import { saveGlossary } from './actions';

export const metadata: Metadata = { title: 'Daftar istilah' };

const KINDS: Record<TermKind, string> = { tokoh: 'Tokoh', tempat: 'Tempat', jurus: 'Jurus', lainnya: 'Lainnya' };

export default async function GlossaryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const db = getDb();
  const work = getEditableWork(db, Number((await params).id));
  if (!work) notFound();
  const terms = listGlossary(db, work.id);
  const kinds = (value: TermKind) => (
    <select name="kind" aria-label="Jenis istilah" defaultValue={value} className="field w-32">
      {Object.entries(KINDS).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <PageHeader eyebrow={`${count(terms.length)} istilah di ${work.title}`} title="Daftar Istilah">
        <Link href={`/admin/karya/${work.id}`} className="btn-alt">
          <Icon name="arrow_back" />
          Data karya
        </Link>
      </PageHeader>
      <p className="max-w-prose text-body text-muted">
        Nama dan istilah di sini dikirim bersama tiap bab supaya terjemahannya seragam. Perubahan berlaku untuk bab yang diterjemahkan setelahnya.
      </p>
      <ActionForm action={saveGlossary} clear label="Tambah istilah">
        <input type="hidden" name="work" value={work.id} />
        <input name="source" required maxLength={120} aria-label="Istilah asli" placeholder="Istilah asli" className="field w-48" />
        <input name="target" required maxLength={120} aria-label="Terjemahan" placeholder="Terjemahan" className="field w-48" />
        {kinds('lainnya')}
        <button type="submit" name="act" value="save" className="btn">
          <Icon name="add" />
          Tambah
        </button>
      </ActionForm>
      {terms.length === 0 ? (
        <p className="text-muted">Belum ada istilah. AI menambahkannya saat menerjemahkan.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {terms.map((term) => (
            <li key={term.id} className="py-3">
              <ActionForm action={saveGlossary} label={`Istilah ${term.source}`}>
                <input type="hidden" name="work" value={work.id} />
                <input type="hidden" name="id" value={term.id} />
                <input name="source" required maxLength={120} aria-label="Istilah asli" defaultValue={term.source} className="field w-48" />
                <input name="target" required maxLength={120} aria-label={`Terjemahan ${term.source}`} defaultValue={term.target} className="field w-48" />
                {kinds(term.kind)}
                <button type="submit" name="act" value="save" className="btn-alt px-4">
                  Simpan
                </button>
                <button type="submit" name="act" value="drop" aria-label={`Hapus istilah ${term.source}`} className="icon-btn hover:text-danger">
                  <Icon name="delete" />
                </button>
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
