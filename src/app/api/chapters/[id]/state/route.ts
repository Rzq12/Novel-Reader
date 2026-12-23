import { chapterResponse, type ChapterRoute } from '@/lib/api';
import { requireApiSession } from '@/lib/auth/guard';

export async function GET(req: Request, route: ChapterRoute) {
  const user = requireApiSession(req);
  return user instanceof Response ? user : chapterResponse(user, route);
}
