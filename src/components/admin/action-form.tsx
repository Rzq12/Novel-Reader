'use client';

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from 'react';

/** Hasil tindakan yang ditampilkan di samping tombolnya. */
export type Outcome = { ok: string } | { error: string } | null;
export type FormAction = (previous: Outcome, form: FormData) => Promise<Outcome>;

/** Formulir pendek dengan keterangan berhasil atau gagal. Isian tidak dikosongkan kecuali `clear` diminta. */
export function ActionForm(props: { action: FormAction; className?: string; clear?: boolean; label?: string; children: ReactNode }) {
  const { action, className = 'flex flex-wrap items-center gap-2', clear = false, label, children } = props;
  const [outcome, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clear && outcome && 'ok' in outcome) form.current?.reset();
  }, [clear, outcome]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { submitter } = event.nativeEvent as SubmitEvent;
    const values = new FormData(event.currentTarget, submitter);
    startTransition(() => run(values));
  };
  return (
    <form ref={form} action={run} onSubmit={submit} aria-label={label} aria-busy={pending} className={className}>
      {children}
      <p role="status" className={`text-body-sm font-semibold empty:hidden ${outcome && 'error' in outcome ? 'text-danger' : ''}`}>
        {pending ? 'Memproses...' : outcome && ('error' in outcome ? outcome.error : outcome.ok)}
      </p>
    </form>
  );
}
