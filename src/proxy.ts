import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from './lib/auth/session';

/** Hanya jalan pintas untuk pengunjung tanpa cookie. Pemeriksaan sebenarnya ada di setiap halaman. */
export function proxy(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/api/')) return Response.json({ error: 'Belum login.' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/|login$|api/health$).*)'] };
