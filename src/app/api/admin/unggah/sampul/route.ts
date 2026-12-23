import { requireApiAdmin } from '@/lib/auth/guard';
import { storeImage } from '@/lib/media';
import { answer, readBody, uploadContext } from '@/lib/upload';

export async function POST(req: Request) {
  const user = requireApiAdmin(req);
  if (user instanceof Response) return user;
  return answer(async () => {
    const origin = (new URL(req.url).searchParams.get('nama') ?? 'sampul').slice(0, 200);
    const data = await readBody(req);
    const { db, dataDir, now } = uploadContext();
    const { hash } = await storeImage(db, dataDir, data, { userId: user.id, origin, license: '' }, now);
    return { hash };
  });
}
