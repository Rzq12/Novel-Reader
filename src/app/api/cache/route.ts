import { requireApiSession } from '@/lib/auth/guard';

/** Meminta peramban mengosongkan cache dan penyimpanan situs ini. Cookie sesi tidak ikut dihapus. */
export function POST(req: Request) {
  const user = requireApiSession(req);
  if (user instanceof Response) return user;
  return Response.json({ ok: true }, { headers: { 'clear-site-data': '"cache", "storage"' } });
}
