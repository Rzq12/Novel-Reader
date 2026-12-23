import '@fontsource-variable/literata';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { currentPrefs } from '@/lib/prefs-store';

export const metadata: Metadata = {
  title: { default: 'Novel Reader', template: '%s | Novel Reader' },
  robots: { index: false, follow: false },
  icons: { icon: { url: '/ikon.svg', type: 'image/svg+xml' } },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F3F5F2' },
    { media: '(prefers-color-scheme: dark)', color: '#12171A' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { theme, accent } = await currentPrefs();
  return (
    <html lang="id" data-theme={theme} data-accent={accent ? undefined : 'off'}>
      <body>{children}</body>
    </html>
  );
}
