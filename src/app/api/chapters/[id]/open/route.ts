import { chapterResponse, requireApiSession, type ChapterRoute } from '@/lib/api';
import { openChapter } from '@/lib/jobs/reading';
import { startReading } from '@/lib/progress';

export async function POST(req: Request, route: ChapterRoute) {
  return (
    requireApiSession(req) ??
    chapterResponse(route, (db, id) => {
      startReading(db, id, new Date());
      openChapter(db, id);
    })
  );
}
