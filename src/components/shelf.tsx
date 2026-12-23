import Link from 'next/link';
import type { ShelfItem } from '@/lib/novels';
import { ChapterNumber } from './chapter-number';

const position = ({ loading, total, current, started }: ShelfItem): string => {
  if (!current) return loading ? 'Mengambil daftar bab' : 'Belum ada bab';
  return started ? `Bab ${current.number} dari ${total} bab` : `${total} bab, belum dibaca`;
};
const chapterHref = (item: ShelfItem) => `/novel/${item.id}/bab/${item.current!.number}`;

/** Novel yang terakhir dibaca tampil besar, karena hampir selalu itu yang dicari. */
export function Shelf({ items }: { items: ShelfItem[] }) {
  const [lead, ...rest] = items;
  if (!lead) return null;
  return (
    <>
      <section data-hue={lead.hue} className="mx-auto flex max-w-3xl gap-4 px-4 pb-10 pt-6 sm:gap-6">
        {lead.current && <ChapterNumber value={lead.current.number} size="hero" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-balance font-display text-4xl font-bold leading-none">
            <Link href={`/novel/${lead.id}`} className="hover:underline">
              {lead.title}
            </Link>
          </h2>
          <p className="mt-2 text-muted">{position(lead)}</p>
          {lead.current && (
            <Link href={chapterHref(lead)} className="btn mt-4">
              {lead.started ? 'Lanjut' : 'Mulai'} bab {lead.current.number}
            </Link>
          )}
        </div>
      </section>
      {rest.length > 0 && (
        <ul className="mx-auto max-w-3xl px-4">
          {rest.map((item) => (
            <li key={item.id} data-hue={item.hue} className="flex items-center gap-4 border-t border-surface py-3">
              <div className="w-16 shrink-0">{item.current && <ChapterNumber value={item.current.number} size="row" />}</div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-2xl font-bold leading-tight">
                  <Link href={`/novel/${item.id}`} className="hover:underline">
                    {item.title}
                  </Link>
                </h2>
                <p className="text-muted">{position(item)}</p>
              </div>
              {item.current && (
                <Link
                  href={chapterHref(item)}
                  aria-label={`${item.started ? 'Lanjut' : 'Mulai'} ${item.title} bab ${item.current.number}`}
                  className="link shrink-0"
                >
                  {item.started ? 'Lanjut' : 'Mulai'}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
