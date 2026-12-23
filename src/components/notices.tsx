import Link from 'next/link';
import { resumeSource } from '@/app/actions';
import { getDb } from '@/lib/db/client';
import { getNotices } from '@/lib/notices';

export function Notices({ inSettings = false }: { inSettings?: boolean }) {
  const notices = getNotices(getDb(), new Date());
  if (notices.length === 0) return null;
  return (
    <div role="status" className="mx-auto mb-6 flex max-w-3xl flex-col gap-2 px-4">
      {notices.map(({ text, action }) => (
        <div key={text} className="flex flex-wrap items-center justify-between gap-x-4 bg-surface px-4 py-2">
          <p className="py-2">{text}</p>
          {action === 'settings' && !inSettings && (
            <Link href="/pengaturan" className="link">
              Buka pengaturan
            </Link>
          )}
          {action === 'resume_source' && (
            <form action={resumeSource}>
              <button type="submit" className="link">
                Coba lagi
              </button>
            </form>
          )}
        </div>
      ))}
    </div>
  );
}
