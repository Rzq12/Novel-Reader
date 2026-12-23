import { getDb } from '@/lib/db/client';
import { workerHealthy } from '@/worker/maintenance';

export const dynamic = 'force-dynamic';

export function GET() {
  try {
    const ok = workerHealthy(getDb(), new Date());
    return Response.json({ ok }, { status: ok ? 200 : 503 });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
