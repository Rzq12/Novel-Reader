import { listModels } from '@/lib/ai/client';
import { requireApiAdmin } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { getEnv } from '@/lib/env';
import { getApiKey, getSettings } from '@/lib/settings';

/** Daftar model dari server AI, sekaligus pemeriksaan sambungan. */
export async function GET(req: Request) {
  const user = requireApiAdmin(req);
  if (user instanceof Response) return user;
  const db = getDb();
  const apiKey = getApiKey(db, getEnv().APP_SECRET);
  if (!apiKey) return Response.json({ models: [], error: 'API key belum diisi.' });
  try {
    return Response.json({ models: await listModels({ baseUrl: getSettings(db).baseUrl, apiKey }), error: null });
  } catch (error) {
    return Response.json({ models: [], error: error instanceof Error ? error.message : 'Server AI tidak menjawab.' });
  }
}
