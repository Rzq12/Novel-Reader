import type { Metadata } from 'next';
import { ActionForm } from '@/components/admin/action-form';
import { Badge } from '@/components/admin/bits';
import { PageHeader } from '@/components/ui/bits';
import { requireAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { listSources } from '@/lib/imports';
import { count, date } from '@/lib/labels';
import { updateSource } from './actions';

export const metadata: Metadata = { title: 'Sumber konten' };

export default async function SourcesPage() {
  await requireAdmin();
  const sources = listSources(getDb());
  return (
    <>
      <PageHeader eyebrow="Asal karya dan aturannya" title="Sumber Konten" />
      <ul className="flex flex-col gap-6">
        {sources.map((source) => (
          <li key={source.id} className="flex flex-col gap-4 rounded-sm border border-line bg-elevated p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-2 font-display text-headline-md">{source.name}</h2>
              <Badge tone={source.enabled ? 'baik' : 'biasa'}>{source.enabled ? 'Aktif' : 'Dimatikan'}</Badge>
              <Badge>{source.automatic ? 'Metadata otomatis' : 'Diisi sendiri'}</Badge>
              <span className="text-body-sm tabular-nums text-muted">{count(source.works)} karya</span>
            </div>
            {source.baseUrl && (
              <a href={source.baseUrl} target="_blank" rel="noreferrer noopener" className="link self-start break-all">
                {source.baseUrl}
              </a>
            )}
            <ActionForm action={updateSource} label={`Aturan ${source.name}`} className="flex flex-col items-start gap-4">
              <input type="hidden" name="id" value={source.id} />
              <label className="flex w-full flex-col gap-1 text-label">
                Ketentuan penggunaan yang sudah diperiksa
                <textarea name="terms" rows={5} maxLength={2000} defaultValue={source.terms} className="field" />
              </label>
              {source.automatic && (
                <label className="tap flex cursor-pointer items-center gap-3 text-body">
                  <input type="checkbox" name="enabled" defaultChecked={source.enabled} />
                  Izinkan impor metadata dari sumber ini
                </label>
              )}
              {!source.automatic && <input type="hidden" name="enabled" value="on" />}
              <button type="submit" className="btn-alt">
                Simpan
              </button>
              <p className="text-body-sm text-muted">
                {source.reviewedAt ? `Terakhir diperiksa ${date(source.reviewedAt)}.` : 'Belum pernah diperiksa oleh admin.'}
              </p>
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
