import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { Lane } from '../lib/db/schema';
import { removeUnused } from '../lib/media';
import { queueBacklog } from '../lib/jobs/backlog';
import { requeueRunning } from '../lib/jobs/queue';
import type { WorkerDeps } from './handlers';
import { backupDatabase, backupDue, beat, pruneJobs } from './maintenance';
import { createWorker } from './worker';

const IDLE = 1000;
const BEAT = 30_000;

const pause = (ms: number, signal: AbortSignal) => delay(ms, undefined, { signal }).catch(() => undefined);

/** Menjalankan kedua jalur sampai dihentikan. */
export async function runWorker(deps: WorkerDeps & { signal: AbortSignal; dataDir: string }): Promise<void> {
  const { db, signal, now, dataDir } = deps;
  const worker = createWorker(deps);
  requeueRunning(db);

  const lane = async (name: Lane) => {
    while (!signal.aborted) if (!(await worker.processNext(name)) && !queueBacklog(db, name, now())) await pause(IDLE, signal);
  };
  const upkeep = async () => {
    const backups = path.join(dataDir, 'backups');
    while (!signal.aborted) {
      beat(db, now());
      if (backupDue(backups, now())) {
        await backupDatabase(db, backups, now()).catch((error) => console.error('Backup gagal:', error));
        pruneJobs(db, now());
        await removeUnused(db, dataDir, now()).catch((error) => console.error('Pembersihan gambar gagal:', error));
      }
      await pause(BEAT, signal);
    }
  };
  await Promise.all([lane('source'), lane('ai'), upkeep()]);
}
