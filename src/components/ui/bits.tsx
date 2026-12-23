import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon';

export function Progress({ percent, label, thick = false }: { percent: number; label?: string; thick?: boolean }) {
  return (
    <div
      {...(label ? { role: 'progressbar', 'aria-label': label, 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100 } : { 'aria-hidden': true })}
      className={`w-full overflow-hidden rounded-full bg-surface ${thick ? 'h-1.5' : 'h-1'}`}
    >
      <div className="h-full rounded-full bg-hue" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** `open` menghilangkan garis bawahnya di layar kecil. */
export function PageHeader({ eyebrow, title, open = false, children }: { eyebrow: ReactNode; title: ReactNode; open?: boolean; children?: ReactNode }) {
  return (
    <header className={`flex flex-col items-start justify-between gap-6 border-line md:flex-row md:items-end md:border-b md:pb-6 ${open ? '' : 'border-b pb-6'}`}>
      <div className="flex min-w-0 max-w-full flex-col gap-1">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="text-balance break-words font-display text-display-sm text-ink lg:text-display-lg">{title}</h1>
      </div>
      {children}
    </header>
  );
}

/** Judul bagian dengan garis bawah dan keterangan di kanan. */
export function SectionTitle({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-line pb-2">
      <h2 id={id} className="font-display text-headline-md text-ink">
        {title}
      </h2>
      {children}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col items-center gap-4 rounded-sm border border-line bg-elevated px-6 py-16 text-center">
      <Icon name={icon} size={40} className="text-muted" />
      <h2 className="font-display text-headline-md text-ink">{title}</h2>
      <p className="max-w-md text-pretty text-body text-muted">{children}</p>
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </section>
  );
}

export function Panel({ children, action, tone = 'biasa' }: { children: ReactNode; action?: ReactNode; tone?: 'biasa' | 'galat' }) {
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-sm border bg-elevated px-4 py-3 text-body ${tone === 'galat' ? 'border-danger' : 'border-line'}`}
    >
      <p className="min-w-0 break-words">{children}</p>
      {action}
    </div>
  );
}

/** Perpindahan halaman untuk daftar panjang. `href` menerima nomor halaman. */
export function Pager({ page, pages, href, label }: { page: number; pages: number; href: (page: number) => string; label: string }) {
  if (pages <= 1) return null;
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      {page > 1 && (
        <Link href={href(page - 1)} aria-label="Halaman sebelumnya" className="icon-btn">
          <Icon name="chevron_left" size={20} />
        </Link>
      )}
      {near.map((n, i) => (
        <span key={n} className="contents">
          {i > 0 && n - near[i - 1]! > 1 && (
            <span aria-hidden="true" className="text-muted">
              …
            </span>
          )}
          <Link href={href(n)} aria-label={`Halaman ${n}`} aria-current={n === page ? 'page' : undefined} className="chip tabular-nums">
            {n}
          </Link>
        </span>
      ))}
      {page < pages && (
        <Link href={href(page + 1)} aria-label="Halaman berikutnya" className="icon-btn">
          <Icon name="chevron_right" size={20} />
        </Link>
      )}
    </nav>
  );
}

export function Field(props: { name: string; label: string; error?: string; help?: ReactNode; children: ReactNode; className?: string }) {
  const { name, label, error, help, children, className = '' } = props;
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={name} className="text-label text-ink">
        {label}
      </label>
      {children}
      {(error || help) && (
        <p id={`${name}-ket`} className={`text-body-sm ${error ? 'font-semibold text-danger' : 'text-muted'}`}>
          {error ?? help}
        </p>
      )}
    </div>
  );
}
