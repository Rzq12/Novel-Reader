import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { count } from '@/lib/labels';
import { readingStats } from '@/lib/library';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireSession();
  const { works, chapters } = readingStats(getDb(), user.id, new Date());
  return (
    <AppShell name={user.displayName} admin={user.role === 'admin'} summary={`${count(works)} karya · ${count(chapters)} bab dibaca`}>
      {children}
    </AppShell>
  );
}
