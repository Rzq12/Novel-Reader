import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDb, type Db } from '../db/client';
import { getEnv } from '../env';
import { readSession, SESSION_COOKIE } from './session';

/** Untuk halaman dan server action. Next.js sendiri menolak action dari situs lain. */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!readSession(getDb(), token, new Date())) redirect('/login');
}

/** Untuk route API: null kalau boleh lanjut. */
export const requireApiSession = (req: Request): Response | null =>
  apiGuard(getDb(), getEnv().APP_ORIGIN, req, new Date());

export function apiGuard(db: Db, appOrigin: string, req: Request, now: Date): Response | null {
  const token = req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!readSession(db, token, now)) return Response.json({ error: 'Belum login.' }, { status: 401 });
  if (req.method !== 'GET' && req.headers.get('origin') !== appOrigin)
    return Response.json({ error: 'Permintaan ditolak.' }, { status: 403 });
  return null;
}
