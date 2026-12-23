import { requireImageSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { getEnv } from '@/lib/env';
import { readImage } from '@/lib/media';
import { canSeeImage } from '@/lib/reading-page';

/** Gambar unggahan. Alamatnya memuat hash isinya, jadi peramban boleh menyimpannya selamanya. */
export async function GET(req: Request, { params }: { params: Promise<{ hash: string; size: string }> }) {
  const user = requireImageSession(req);
  if (user instanceof Response) return user;
  const { hash, size } = await params;
  const etag = `"${hash.slice(0, 32)}-${size}"`;
  if (!canSeeImage(getDb(), user, hash)) return new Response(null, { status: 404 });
  const headers = {
    'cache-control': 'private, max-age=31536000, immutable',
    etag,
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
  };
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  const data = await readImage(getEnv().DATA_DIR, hash, Number(size));
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), { headers: { ...headers, 'content-type': 'image/webp', 'content-length': String(data.length) } });
}
