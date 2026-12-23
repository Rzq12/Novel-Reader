import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { getDb, type Db } from '../db/client';
import type { Role } from '../db/schema';
import { getEnv } from '../env';
import { allow } from '../rate-limit';
import { readSession, SESSION_COOKIE } from './session';
import type { SessionUser } from './users';

const PER_MINUTE: Record<Role, number> = { pembaca: 240, admin: 1200 };
/** Satu halaman bisa memuat puluhan gambar, jadi gambar dihitung terpisah dari permintaan lain. */
const IMAGES_PER_MINUTE = 1800;

/** Dibaca sekali per permintaan, walau layout dan halamannya sama-sama membutuhkannya. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  // Cookie dibaca lebih dulu, supaya Next.js tahu halaman ini tidak bisa disiapkan saat build.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return readSession(getDb(), token, new Date());
});

/** Untuk halaman dan server action. Next.js sendiri menolak action dari situs lain. */
export async function requireSession(): Promise<SessionUser> {
  return (await currentUser()) ?? redirect('/login');
}

/** Halaman dan action pengelolaan. Pembaca biasa mendapat 404, sama seperti alamat yang tidak ada. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireSession();
  return user.role === 'admin' ? user : notFound();
}

/** Untuk route API: pengguna yang sah, atau jawaban penolakan yang harus dikembalikan. */
export const requireApiSession = (req: Request): SessionUser | Response =>
  apiGuard(getDb(), getEnv().APP_ORIGIN, req, new Date());
export const requireImageSession = (req: Request): SessionUser | Response =>
  apiGuard(getDb(), getEnv().APP_ORIGIN, req, new Date(), undefined, 'gambar');
export const requireApiAdmin = (req: Request): SessionUser | Response =>
  apiGuard(getDb(), getEnv().APP_ORIGIN, req, new Date(), 'admin');

const reject = (status: number, error: string) => Response.json({ error }, { status });

export function apiGuard(db: Db, appOrigin: string, req: Request, now: Date, role?: Role, bucket: 'api' | 'gambar' = 'api'): SessionUser | Response {
  const token = req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  const user = readSession(db, token, now);
  if (!user) return reject(401, 'Belum login.');
  if (req.method !== 'GET' && req.headers.get('origin') !== appOrigin) return reject(403, 'Permintaan ditolak.');
  if (role && user.role !== role) return reject(403, 'Hanya admin yang boleh melakukan ini.');
  const limit = bucket === 'gambar' ? IMAGES_PER_MINUTE : PER_MINUTE[user.role];
  if (!allow(`${bucket}:${user.id}`, limit, 60_000, now.getTime()))
    return reject(429, 'Terlalu banyak permintaan. Coba lagi sebentar lagi.');
  return user;
}
