import { chapterResponse, requireApiSession, type ChapterRoute } from '@/lib/api';
import { openChapter } from '@/lib/jobs/reading';
import { startReading } from '@/lib/progress';

export async function POST(req: Request, route: ChapterRoute) {
  const denied = requireApiSession(req);
  if (denied) return denied;
  const { restored } = ((await req.json().catch(() => null)) ?? {}) as { restored?: unknown };
  return chapterResponse(route, (db, id) => {
    if (restored !== true) startReading(db, id, new Date());
    openChapter(db, id);
  });
}
