import { chapterResponse, type ChapterRoute } from '@/lib/api';
import { requireApiAdmin } from '@/lib/auth/guard';
import { retryChapter } from '@/lib/jobs/reading';

export async function POST(req: Request, route: ChapterRoute) {
  const user = requireApiAdmin(req);
  return user instanceof Response ? user : chapterResponse(user, route, retryChapter);
}
