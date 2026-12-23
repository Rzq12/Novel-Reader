import { z } from 'zod';
import { requireApiSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { storePrefs } from '@/lib/prefs-store';

const Body = z.record(z.string(), z.unknown());

export async function POST(req: Request) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: 'Isinya tidak dikenal.' }, { status: 400 });
  return Response.json(storePrefs(getDb(), user.id, body.data));
}
