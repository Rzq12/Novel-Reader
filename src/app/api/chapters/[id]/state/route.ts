import { chapterResponse, requireApiSession, type ChapterRoute } from '@/lib/api';

export async function GET(req: Request, route: ChapterRoute) {
  return requireApiSession(req) ?? chapterResponse(route);
}
