import { z } from 'zod';
import { notFoundResponse, type ChapterRoute } from '@/lib/api';
import { requireApiSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { setChapterMark } from '@/lib/library';

const Body = z.object({ marked: z.boolean(), paragraph: z.int().min(0).default(0) });

export async function POST(req: Request, { params }: ChapterRoute) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: 'Isinya tidak dikenal.' }, { status: 400 });
  const marked = setChapterMark(getDb(), user, Number((await params).id), body.data.marked, body.data.paragraph, new Date());
  return marked === null ? notFoundResponse('Bab') : Response.json({ marked });
}
