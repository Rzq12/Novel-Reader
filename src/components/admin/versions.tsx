import {
  approveVersion,
  rejectVersion,
  saveManual,
} from '@/app/(app)/admin/terjemahan/actions';
import { clock } from '@/lib/labels';
import { fromParagraphs } from '@/lib/manuscript';
import { renderInline } from '@/lib/text/inline';
import type { VersionInfo } from '@/lib/translations';
import { ActionForm } from './action-form';
import { Badge, Card } from './bits';

const STATE = { tinjau: 'Perlu ditinjau', terbit: 'Terbit', ditolak: 'Ditolak', arsip: 'Arsip' } as const;

/** Semua versi terjemahan satu bab, dengan teks asli di sampingnya untuk diperiksa manusia. */
export function Versions(props: {
  chapterId: number;
  titleSrc: string;
  source: string[] | null;
  versions: VersionInfo[];
  allowed: boolean;
  /** false untuk bacaan pribadi: versi terbaru langsung dipakai, tanpa langkah penerbitan. */
  reviewed: boolean;
}) {
  const { chapterId, titleSrc, source, versions, allowed, reviewed } = props;
  if (!allowed && versions.length === 0) return null;
  const latest = versions.find((v) => v.state !== 'ditolak');
  const used = versions.find((v) => v.state === 'terbit') ?? versions.find((v) => v.state === 'tinjau');
  const label = (v: VersionInfo) => (reviewed || v.state === 'ditolak' ? STATE[v.state] : v === used ? 'Dipakai' : 'Arsip');
  return (
    <Card id="versi" title="Terjemahan">
      {!allowed && <p className="text-body text-muted">Izin menerjemahkan belum dicatat, jadi versi di bawah ini tidak bisa diterbitkan.</p>}
      {versions.length === 0 && <p className="text-muted">Belum ada terjemahan.</p>}
      <ul className="flex flex-col divide-y divide-line">
        {versions.map((v, i) => (
          <li key={v.id} className="flex flex-col gap-4 py-4 first:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-title">Versi {v.version}</h3>
              <Badge tone={v.state === 'ditolak' ? 'awas' : v.state === 'terbit' || (!reviewed && v === used) ? 'baik' : 'biasa'}>{label(v)}</Badge>
              <span className="text-body-sm text-muted">
                {v.provider === 'manual' ? 'Suntingan manusia' : [v.provider, v.model].filter(Boolean).join(' · ')} · {clock(v.createdAt)}
              </span>
            </div>
            <div className="text-body-sm">
              <p className="tabular-nums text-muted">
                {v.quality.translated} dari {v.quality.source} paragraf{v.quality.length > 0 && `, panjang ${v.quality.length}% dari aslinya`}
              </p>
              {v.quality.warnings.map((warning) => (
                <p key={warning} className="font-semibold text-danger">
                  {warning}
                </p>
              ))}
              {v.reviewedAt && (
                <p className="text-muted">
                  {v.state === 'ditolak' ? 'Ditolak' : 'Disetujui'} oleh {v.reviewer ?? 'admin'}, {clock(v.reviewedAt)}
                  {v.reviewNote && `: ${v.reviewNote}`}
                </p>
              )}
            </div>
            {allowed && v.state !== 'ditolak' && (
              <div className="flex flex-wrap items-start gap-4">
                {(reviewed ? v.state !== 'terbit' : v !== used) && (
                  <ActionForm action={approveVersion}>
                    <input type="hidden" name="id" value={v.id} />
                    <button type="submit" className="btn">
                      {v.state === 'arsip' ? 'Pakai versi ini lagi' : reviewed ? 'Setujui dan terbitkan' : 'Pakai versi ini'}
                    </button>
                  </ActionForm>
                )}
                <ActionForm action={rejectVersion}>
                  <input type="hidden" name="id" value={v.id} />
                  <input name="note" aria-label="Alasan menolak" placeholder="Alasan menolak" maxLength={1000} className="field w-56" />
                  <button type="submit" className="btn-danger">
                    Tolak
                  </button>
                </ActionForm>
              </div>
            )}
            <details open={i === 0 && v.state === 'tinjau'}>
              <summary className="link">Bandingkan dengan teks asli</summary>
              <ol className="mt-4 divide-y divide-line border-y border-line">
                <li className="grid gap-x-8 gap-y-2 py-4 font-semibold md:grid-cols-2">
                  <p className="text-muted">{titleSrc}</p>
                  <p>{v.title}</p>
                </li>
                {v.paragraphs.map((text, n) => (
                  <li key={n} className="grid gap-x-8 gap-y-2 py-4 font-read text-reading-sm md:grid-cols-2">
                    <p className="whitespace-pre-line break-words text-muted">{renderInline(source?.[n] ?? '')}</p>
                    <p className="whitespace-pre-line break-words">{renderInline(text)}</p>
                  </li>
                ))}
              </ol>
            </details>
          </li>
        ))}
      </ul>
      {allowed && source && (
        <details className="border-t border-line pt-4">
          <summary className="link">Sunting terjemahan sendiri</summary>
          <ActionForm action={saveManual} label="Sunting terjemahan" className="mt-4 flex flex-col items-start gap-4">
            <input type="hidden" name="chapter" value={chapterId} />
            <label className="flex w-full flex-col gap-1 text-label">
              Judul terjemahan
              <input name="title" required maxLength={300} defaultValue={latest?.title ?? ''} className="field" />
            </label>
            <label className="flex w-full flex-col gap-1 text-label">
              Isi terjemahan
              <textarea
                name="text"
                rows={14}
                required
                lang="id"
                defaultValue={fromParagraphs(latest?.paragraphs ?? [])}
                placeholder="Pisahkan paragraf dengan baris kosong."
                className="field font-read text-reading-sm font-normal"
              />
            </label>
            <p className="text-body-sm text-muted">
              Naskah asli punya {source.length} paragraf. Jumlahnya harus sama supaya versi ini bisa diterbitkan.
            </p>
            <button type="submit" className="btn-alt">
              Simpan sebagai versi baru
            </button>
          </ActionForm>
        </details>
      )}
    </Card>
  );
}
