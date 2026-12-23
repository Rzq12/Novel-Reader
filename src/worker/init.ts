import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { syncAdminPassword } from '../lib/auth/password';
import { openDb } from '../lib/db/client';
import { getEnv } from '../lib/env';
import { dropUnreadableApiKey } from '../lib/settings';

/** Dijalankan sekali sebelum web dan worker: migrasi database, kata sandi, dan kunci. */
const env = getEnv();
mkdirSync(env.DATA_DIR, { recursive: true });
const db = openDb(path.join(env.DATA_DIR, 'novel.db'));
syncAdminPassword(db, env.ADMIN_PASSWORD);
dropUnreadableApiKey(db, env.APP_SECRET);
db.$client.close();
