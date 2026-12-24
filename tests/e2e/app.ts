import './clock';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { syncAdminPassword } from '../../src/lib/auth/users';
import { openDb } from '../../src/lib/db/client';
import { saveSettings } from '../../src/lib/settings';
import { runWorker } from '../../src/worker/run';
import { goodAnswer, startFakeAi } from '../helpers/fake-ai';
import { chapterPage, listPage } from '../helpers/fixtures';
import { API_KEY, PASSWORD } from './constants';
import { seedGallery } from './gallery';
import { seedHardStates } from './seed';

/**
 * Menjalankan aplikasi hasil build dengan worker asli, tetapi sumber novel dan AI tiruan.
 * Database baru di setiap jalan, dan tidak ada permintaan ke internet.
 */
const dataDir = mkdtempSync(path.join(tmpdir(), 'novel-e2e-'));
const secret = 'rahasia-khusus-tes-browser-1234567890';
const port = process.env.PORT!;
const server = process.env.SERVER ?? 'dist/image/server.js';
const CHAPTERS = 120;
const PER_PAGE = 40;

const ai = await startFakeAi(async (req, index) => {
  // Terjemahan pertama lebih lama dari jeda pemeriksaan halaman (5 detik), supaya teks Inggris sempat tampil.
  await delay(index === 0 ? 7000 : 1000);
  return req.model === 'model-rusak' ? { status: 404 } : { text: goodAnswer(req, '', process.env.SEED === 'galeri' ? 45 : 12) };
});

const source = {
  async get(url: string): Promise<string> {
    await delay(300);
    const { pathname, searchParams } = new URL(url);
    const chapter = pathname.match(/chapter-(\d+)$/)?.[1];
    if (chapter)
      return chapterPage(
        Array.from({ length: 40 }, (_, i) => `Chapter ${chapter} paragraph ${i + 1}. ${'The <em>old</em> gate stayed shut. '.repeat(4)}`),
      );
    const first = (Number(searchParams.get('cpage') ?? 1) - 1) * PER_PAGE + 1;
    return listPage(Array.from({ length: PER_PAGE }, (_, i) => first + i), CHAPTERS / PER_PAGE);
  },
};

const db = openDb(path.join(dataDir, 'novel.db'));
syncAdminPassword(db, PASSWORD);
if (process.env.SEED === 'keadaan') seedHardStates(db, secret, ai.baseUrl);
else saveSettings(db, secret, { baseUrl: ai.baseUrl, apiKey: API_KEY, mainModel: 'model-a', windowSize: 1, autoAll: false });
if (process.env.SEED === 'galeri') await seedGallery(db, dataDir, new Date());

const web = spawn(process.execPath, ['--import', pathToFileURL(path.resolve('dist/e2e/clock.mjs')).href, server], {
  stdio: 'inherit',
  env: {
    ...process.env,
    HOSTNAME: '0.0.0.0',
    DATA_DIR: dataDir,
    APP_ORIGIN: `http://localhost:${port}`,
    APP_SECRET: secret,
    ADMIN_PASSWORD: PASSWORD,
  },
});
const stop = new AbortController();
for (const name of ['SIGTERM', 'SIGINT'] as const) process.on(name, () => stop.abort());
web.on('exit', () => stop.abort());

await runWorker({ db, secret, source, now: () => new Date(), signal: stop.signal, dataDir });
web.kill();
db.$client.close();
rmSync(dataDir, { recursive: true, force: true });
process.exit(0);
