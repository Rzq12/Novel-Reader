import type { ReactNode } from 'react';

export function Badge({ children, tone = 'biasa' }: { children: ReactNode; tone?: 'biasa' | 'baik' | 'awas' }) {
  const tones = { biasa: 'border-outline text-muted', baik: 'border-transparent bg-soft text-on-soft', awas: 'border-danger/50 text-danger' };
  return <span className={`inline-flex shrink-0 items-center rounded-xs border px-2 py-0.5 text-label-sm ${tones[tone]}`}>{children}</span>;
}

export function Card({ title, id, children, className = '' }: { title: string; id: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`flex flex-col gap-4 rounded-sm border border-line bg-elevated p-4 sm:p-6 ${className}`}>
      <h2 id={id} className="font-display text-headline-md">
        {title}
      </h2>
      {children}
    </section>
  );
}

export const percent = (done: number, total: number): number => (total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0);
export const fileSize = (bytes: number): string =>
  bytes < 1_048_576
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1_048_576).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;
