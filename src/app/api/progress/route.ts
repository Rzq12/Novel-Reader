import { z } from 'zod';
import { requireApiSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { saveProgress } from '@/lib/progress';

const Body = z.object({ chapterId: z.int(), paragraph: z.int() });

export async function POST(req: Request) {
  const denied = requireApiSession(req);
  if (denied) return denied;
  const body = Body.safeParse(await req.json().catch(() => null));
  const saved = body.success && saveProgress(getDb(), body.data.chapterId, body.data.paragraph, new Date());
  return Response.json({ ok: saved }, { status: saved ? 200 : 400 });
}
