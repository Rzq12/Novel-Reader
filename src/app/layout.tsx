import '@fontsource-variable/literata';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { PREFS_COOKIE, readPrefs } from '@/lib/prefs';

export const metadata: Metadata = {
  title: { default: 'Novel Saya', template: '%s | Novel Saya' },
  robots: { index: false, follow: false },
  // Belum ada logo, jadi ikon kosong mencegah browser meminta favicon.ico.
  icons: { icon: 'data:,' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { theme } = readPrefs((await cookies()).get(PREFS_COOKIE)?.value);
  return (
    <html lang="id" data-theme={theme}>
      <body>{children}</body>
    </html>
  );
}
