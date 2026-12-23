import { chapterResponse, requireApiSession, type ChapterRoute } from '@/lib/api';
import { retryChapter } from '@/lib/jobs/reading';

export async function POST(req: Request, route: ChapterRoute) {
  return requireApiSession(req) ?? chapterResponse(route, retryChapter);
}
