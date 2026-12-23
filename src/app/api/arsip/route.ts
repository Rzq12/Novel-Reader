import { requireApiSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { exportArchive } from '@/lib/library';
import { wibDate } from '@/lib/time';

export function GET(req: Request) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  const now = new Date();
  return new Response(JSON.stringify(exportArchive(getDb(), user, now), null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="arsip-baca-${wibDate(now)}.json"`,
      'cache-control': 'no-store',
    },
  });
}
