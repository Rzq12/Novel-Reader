import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { openDb } from '../lib/db/client';
import { getEnv } from '../lib/env';
import { createSourceClient } from '../lib/sources/hangulplanet/client';
import { runWorker } from './run';

const env = getEnv();
const db = openDb(path.join(env.DATA_DIR, 'novel.db'));
const stop = new AbortController();
for (const name of ['SIGTERM', 'SIGINT'] as const) process.on(name, () => stop.abort());

const now = () => new Date();
const source = createSourceClient({ db, fetch, now, sleep: (ms) => delay(ms) });
await runWorker({ db, secret: env.APP_SECRET, source, now, signal: stop.signal, dataDir: env.DATA_DIR });
db.$client.close();
process.exit(0);
