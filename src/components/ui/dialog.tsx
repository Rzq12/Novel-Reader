'use client';

import type { ReactNode, RefObject } from 'react';
import { Icon } from './icon';

/** Dialog bawaan peramban: fokus terkunci di dalamnya, dan Escape atau klik di luar menutupnya. */
export function Dialog({ ref, title, children }: { ref: RefObject<HTMLDialogElement | null>; title: string; children: ReactNode }) {
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="m-auto max-h-[min(90dvh,48rem)] w-[min(94vw,28rem)] overflow-hidden rounded-md border border-outline bg-elevated p-0 font-ui backdrop:bg-black/50 open:flex"
    >
      <div className="flex max-h-[inherit] min-h-0 w-full flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-line py-3 pl-6 pr-3">
          <h2 className="font-display text-headline-md">{title}</h2>
          <button type="button" aria-label="Tutup" onClick={() => ref.current?.close()} className="icon-btn">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">{children}</div>
      </div>
    </dialog>
  );
}
