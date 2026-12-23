'use client';

import { useRef, type ReactNode } from 'react';

/** Tombol yang meminta kepastian dulu lewat dialog sebelum menjalankan tindakan yang sulit dibatalkan. */
export function ConfirmForm(props: {
  action: (form: FormData) => void | Promise<void>;
  trigger: ReactNode;
  triggerClass?: string;
  triggerLabel?: string;
  title: string;
  confirm: string;
  fields?: Record<string, string | number>;
  children: ReactNode;
}) {
  const { action, trigger, triggerClass = 'btn-danger', triggerLabel, title, confirm, fields = {}, children } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" aria-label={triggerLabel} onClick={() => dialog.current?.showModal()} className={triggerClass}>
        {trigger}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto w-[min(92vw,28rem)] rounded-md border border-outline bg-elevated p-0 text-left backdrop:bg-black/50"
      >
        <form
          action={async (form) => {
            await action(form);
            dialog.current?.close();
          }}
          className="flex flex-col gap-4 p-6"
        >
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <h2 className="font-display text-headline-md">{title}</h2>
          <p className="text-body normal-case tracking-normal text-muted">{children}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className="btn-alt">
              Batal
            </button>
            <button type="submit" className="btn-danger">
              {confirm}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
