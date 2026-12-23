import { chapterResponse, type ChapterRoute } from '@/lib/api';
import { requireApiSession } from '@/lib/auth/guard';
import { openChapter } from '@/lib/jobs/reading';
import { startReading } from '@/lib/progress';

export async function POST(req: Request, route: ChapterRoute) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  const { restored } = ((await req.json().catch(() => null)) ?? {}) as { restored?: unknown };
  return chapterResponse(user, route, (db, id) => {
    if (restored !== true) startReading(db, user.id, id, new Date());
    // Pengambilan dan terjemahan memakai kuota pemilik, jadi hanya admin yang memicunya.
    if (user.role === 'admin') openChapter(db, id);
  });
}
