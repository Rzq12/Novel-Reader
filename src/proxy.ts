import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from './lib/auth/cookie';

/** Hanya jalan pintas untuk pengunjung tanpa cookie. Pemeriksaan sebenarnya ada di setiap halaman. */
export function proxy(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/api/') || pathname.startsWith('/media/')) return Response.json({ error: 'Belum login.' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

/** Unggahan dikecualikan karena proxy memotong isi permintaan di atas 10 MB. Route-nya memeriksa sesi sendiri. */
export const config = { matcher: ['/((?!_next/|covers/|ikon\\.svg$|login$|daftar$|api/health$|api/admin/unggah).*)'] };
