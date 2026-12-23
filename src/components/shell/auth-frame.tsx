import type { ReactNode } from 'react';
import type { Hue } from '@/lib/theme';
import { Cover } from '../ui/cover';
import { Icon } from '../ui/icon';

/** Bingkai halaman masuk dan daftar: formulir di satu sisi, ilustrasi sampul di sisi lain pada layar lebar. */
export function AuthFrame({ title, hue, children }: { title: string; hue: Hue; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-cols-1 lg:grid-cols-12">
      <div className="mx-auto flex w-full max-w-md flex-col justify-center gap-8 px-6 py-12 lg:col-span-7">
        <p className="flex items-center gap-2">
          <Icon name="menu_book" size={22} className="text-primary" />
          <span className="font-display text-headline-md tracking-tight">NOVEL READER</span>
        </p>
        <h1 className="font-display text-display-sm lg:text-display-lg">{title}</h1>
        {children}
      </div>
      <div className="hidden items-center justify-center border-l border-line bg-surface p-12 lg:col-span-5 lg:flex">
        <div className="w-full max-w-xs rounded-sm border border-line bg-elevated p-2">
          <Cover hue={hue} cover={null} alt="" sizes="320px" eager />
        </div>
      </div>
    </main>
  );
}
