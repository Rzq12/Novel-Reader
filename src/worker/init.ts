import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { syncAdminPassword } from '../lib/auth/password';
import { openDb } from '../lib/db/client';
import { getEnv } from '../lib/env';

/** Dijalankan sekali sebelum web dan worker: migrasi database dan kata sandi. */
const env = getEnv();
mkdirSync(env.DATA_DIR, { recursive: true });
const db = openDb(path.join(env.DATA_DIR, 'novel.db'));
syncAdminPassword(db, env.ADMIN_PASSWORD);
db.$client.close();
