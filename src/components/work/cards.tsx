import Link from 'next/link';
import { saveToLibrary } from '@/app/actions';
import type { WorkCard } from '@/lib/catalog';
import { authorLabel, chapterHref, count, genreLabel, KIND, STATUS, workHref } from '@/lib/labels';
import { Progress } from '../ui/bits';
import { Cover } from '../ui/cover';
import { Icon } from '../ui/icon';

export const chapterCount = (work: WorkCard): string =>
  [work.total > 0 ? `${count(work.total)} bab` : 'Belum ada bab', work.status && STATUS[work.status]].filter(Boolean).join(' · ');

/** Kartu sampul tegak untuk kisi. */
export function CoverCard({ work, progress = false, note }: { work: WorkCard; progress?: boolean; note?: string }) {
  return (
    <Link href={workHref(work)} data-hue={work.hue} className="group flex flex-col gap-2">
      <div>
        <Cover
          hue={work.hue}
          cover={work.cover}
          alt=""
          sizes="(min-width: 1024px) 140px, (min-width: 640px) 30vw, 45vw"
          className="transition-colors duration-[120ms] group-hover:border-hue"
        />
        {progress && (
          <div className="mt-1">
            <Progress percent={work.percent} />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="break-words text-title leading-snug text-ink group-hover:text-hue">{work.title}</h3>
        <p className="text-body-sm text-muted">{authorLabel(work)}</p>
        <p className="text-body-sm tabular-nums text-muted">
          {note ??
            (work.completed ? 'Selesai dibaca' : work.started ? `Bab ${work.current!.number} · ${work.percent}%` : `${KIND[work.kind]} · ${count(work.total)} bab`)}
        </p>
      </div>
    </Link>
  );
}

/** Kisi dua kolom di ponsel, enam kolom di layar lebar. */
export function CoverGrid({ works, progress, note }: { works: WorkCard[]; progress?: boolean; note?: (work: WorkCard) => string }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 md:grid-cols-6">
      {works.map((work) => (
        <li key={work.id}>
          <CoverCard work={work} progress={progress} note={note?.(work)} />
        </li>
      ))}
    </ul>
  );
}

/** Kartu mendatar kecil, dipakai di Terakhir Dibaca dan Rekomendasi. */
export function SmallCard({ work, wide = false, children }: { work: WorkCard; wide?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={workHref(work)}
      data-hue={work.hue}
      className={`group flex gap-4 rounded-sm border border-line bg-elevated p-4 transition-colors duration-[120ms] ${wide ? 'hover:border-hue' : 'items-center hover:border-muted'}`}
    >
      <div className={`shrink-0 ${wide ? 'w-20' : 'w-14'}`}>
        <Cover hue={work.hue} cover={work.cover} alt="" sizes={wide ? '80px' : '56px'} />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-label-sm uppercase text-hue">{genreLabel(work)}</span>
        <h3 className="break-words text-title text-ink group-hover:text-hue">{work.title}</h3>
        {children}
      </div>
    </Link>
  );
}

export function SaveButton({ work, size = 'biasa' }: { work: Pick<WorkCard, 'id' | 'saved'>; size?: 'biasa' | 'besar' }) {
  return (
    <form action={saveToLibrary}>
      <input type="hidden" name="id" value={work.id} />
      <input type="hidden" name="saved" value={work.saved ? '0' : '1'} />
      <button type="submit" aria-pressed={work.saved} className={`btn-alt ${size === 'besar' ? 'py-[15px]' : ''}`}>
        <Icon name={work.saved ? 'bookmark-fill' : 'bookmark_add'} size={size === 'besar' ? 20 : 18} className={work.saved ? 'text-hue' : ''} />
        {work.saved ? 'Tersimpan' : 'Simpan ke Pustaka'}
      </button>
    </form>
  );
}

/** Tombol utama untuk membuka bacaan, atau null kalau belum ada bab. */
export function ReadLink({ work, className = 'btn', label }: { work: WorkCard; className?: string; label?: string }) {
  if (!work.current) return null;
  return (
    <Link href={chapterHref(work, work.current.number)} className={className}>
      {label ?? `${work.started ? 'Lanjut' : 'Mulai'} Bab ${work.current.number}`}
    </Link>
  );
}
