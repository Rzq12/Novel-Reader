import Link from 'next/link';
import { resumeSource } from '@/app/actions';
import { getDb } from '@/lib/db/client';
import { getNotices } from '@/lib/notices';
import { Panel } from './ui/bits';

/** Hal yang menahan pengambilan atau terjemahan. Hanya untuk admin, karena pembaca tidak bisa memperbaikinya. */
export function Notices({ inSettings = false }: { inSettings?: boolean }) {
  // oxlint-disable-next-line react/purity -- komponen server, dijalankan sekali per permintaan
  const notices = getNotices(getDb(), new Date());
  if (notices.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {notices.map(({ text, action }) => (
        <Panel
          key={text}
          action={
            action === 'settings' && !inSettings ? (
              <Link href="/admin/ai" className="link">
                Buka pengaturan AI
              </Link>
            ) : action === 'resume_source' ? (
              <form action={resumeSource}>
                <button type="submit" className="link">
                  Coba lagi
                </button>
              </form>
            ) : null
          }
        >
          {text}
        </Panel>
      ))}
    </div>
  );
}
