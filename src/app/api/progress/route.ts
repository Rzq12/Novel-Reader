import { z } from 'zod';
import { requireApiSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { canOpenChapter } from '@/lib/library';
import { saveProgress } from '@/lib/progress';

const Body = z.object({ chapterId: z.int(), paragraph: z.int(), finished: z.boolean().default(false) });

export async function POST(req: Request) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  const db = getDb();
  const saved =
    body.success &&
    canOpenChapter(db, user, body.data.chapterId) &&
    saveProgress(db, user.id, body.data.chapterId, body.data.paragraph, new Date(), body.data.finished);
  return Response.json({ ok: saved }, { status: saved ? 200 : 400 });
}
