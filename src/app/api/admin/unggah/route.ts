import { z } from 'zod';
import { requireApiAdmin } from '@/lib/auth/guard';
import { answer, openUpload, readBody, UploadError, uploadContext } from '@/lib/upload';

const Plan = z.object({
  novelId: z.int(),
  total: z.int().min(1).max(2000),
  number: z.int().min(0).max(1_000_000).optional(),
  title: z.string().max(300).optional(),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Membuka unggahan bab. Berkasnya dikirim satu per satu setelah ini. */
export async function POST(req: Request) {
  const user = requireApiAdmin(req);
  if (user instanceof Response) return user;
  return answer(async () => {
    const plan = Plan.safeParse(parseJson((await readBody(req, 65_536)).toString('utf8')));
    if (!plan.success) throw new UploadError('Isian unggahan belum lengkap.');
    const { db, now } = uploadContext();
    return openUpload(db, plan.data, user.id, now);
  });
}
