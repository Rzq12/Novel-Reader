import type { NextConfig } from 'next';

/** Skrip dan gaya sisipan masih diizinkan karena Next.js memakainya. Sisanya dikunci ke situs ini, termasuk tujuan formulir dan permintaan. */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  // Arsip komik dibuka di worker peramban.
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  serverExternalPackages: ['better-sqlite3', 'sharp'],
  headers: async () => [
    {
      // Gambar unggahan punya aturan sendiri yang lebih ketat.
      source: '/((?!media/).*)',
      headers: [{ key: 'Content-Security-Policy', value: CSP }],
    },
    {
      source: '/:path*',
      headers: [
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        // Bukan no-referrer: peramban lalu mengirim `Origin: null` dari formulir, dan Next.js menolaknya.
        { key: 'Referrer-Policy', value: 'same-origin' },
      ],
    },
  ],
};

export default config;
