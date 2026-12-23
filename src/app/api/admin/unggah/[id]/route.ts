import { requireApiAdmin } from '@/lib/auth/guard';
import { answer, readBody, receiveFile, uploadContext } from '@/lib/upload';

/** Satu berkas: naskah satu bab, atau satu halaman komik. Isinya dikirim apa adanya, namanya di `?nama=`. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = requireApiAdmin(req);
  if (user instanceof Response) return user;
  return answer(async () => {
    const name = new URL(req.url).searchParams.get('nama') ?? 'tanpa-nama';
    const data = await readBody(req);
    const { db, dataDir, now } = uploadContext();
    return receiveFile(db, dataDir, Number((await params).id), name, data, user.id, now);
  });
}
