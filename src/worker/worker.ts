import { AiAuthError, AiModelError, AiOutputError, AiTransientError } from '../lib/ai/client';
import { writeTx } from '../lib/db/client';
import type { Lane } from '../lib/db/schema';
import { getLane, resumeLane, stopLane, updateLane } from '../lib/jobs/lanes';
import { claimNext, complete, defer, fail } from '../lib/jobs/queue';
import { getApiKey, getSettings } from '../lib/settings';
import { SourceBlockedError, SourceNotFoundError, SourceTransientError } from '../lib/sources/hangulplanet/client';
import { ChapterUnavailableError, ParseError } from '../lib/sources/hangulplanet/parse';
import { nextWibMidnight } from '../lib/time';
import { createHandlers, QuotaError, RightsError, type WorkerDeps } from './handlers';

/** Jeda jalur saat ada gangguan sementara, makin lama kalau berulang. */
const BACKOFF_SECONDS = [30, 120, 600, 1800];

/** Setelah gangguan sebanyak ini, satu pekerjaan dianggap gagal supaya tidak menahan yang lain. */
const MAX_TROUBLES = 6;

/** Galat yang pesannya boleh dibaca pemilik. */
const KNOWN = [RightsError, AiTransientError, SourceTransientError, AiOutputError, AiModelError, SourceNotFoundError, ChapterUnavailableError, ParseError];

const isTransient = (error: unknown): error is AiTransientError | SourceTransientError =>
  error instanceof AiTransientError || error instanceof SourceTransientError;
const isUnknownModel = (error: unknown) => error instanceof AiModelError && error.status === 404;

export function createWorker(deps: WorkerDeps) {
  const { db, secret, now } = deps;
  const handlers = createHandlers(deps);
  const failures: Record<Lane, number> = { source: 0, ai: 0 };
  const troubles = new Map<number, number>();

  const countTrouble = (jobId: number): number => {
    const count = (troubles.get(jobId) ?? 0) + 1;
    troubles.set(jobId, count);
    return count;
  };

  /** Mengerjakan satu pekerjaan. false kalau tidak ada yang bisa dikerjakan sekarang. */
  async function processNext(lane: Lane): Promise<boolean> {
    const state = getLane(db, lane);
    if (state.needsAction || state.pausedUntil > now().getTime()) return false;
    if (lane === 'ai' && getApiKey(db, secret) === null) return false;
    const noModel = lane === 'ai' && getSettings(db).mainModel === null;
    const job = claimNext(db, lane, now(), noModel ? 'translate_chapter' : undefined);
    if (!job) return false;

    const handler = handlers[job.type];
    try {
      await handler.run(job);
      complete(db, job.id);
      troubles.delete(job.id);
      failures[lane] = 0;
      if (state.notice || state.pausedUntil) resumeLane(db, lane);
    } catch (error) {
      if (deps.signal?.aborted) {
        defer(db, job.id, now());
        return false;
      }
      if (error instanceof QuotaError) defer(db, job.id, nextWibMidnight(now()));
      else if (error instanceof SourceBlockedError) defer(db, job.id, now());
      else if (error instanceof AiAuthError || (isUnknownModel(error) && job.type !== 'model_test')) {
        defer(db, job.id, now());
        stopLane(db, lane, (error as Error).message);
      } else if (isTransient(error) && countTrouble(job.id) < MAX_TROUBLES) {
        const seconds = BACKOFF_SECONDS[Math.min(failures[lane]++, BACKOFF_SECONDS.length - 1)]!;
        const wait = (error instanceof AiTransientError ? error.retryAfterMs : undefined) ?? seconds * 1000;
        defer(db, job.id, now());
        updateLane(db, lane, { pausedUntil: now().getTime() + wait, notice: error.message });
      } else {
        const known = KNOWN.some((type) => error instanceof type);
        if (!known) console.error(`Pekerjaan ${job.type} #${job.id} gagal:`, error);
        const message = known ? (error as Error).message : 'Terjadi kesalahan yang tidak dikenal.';
        troubles.delete(job.id);
        writeTx(db, () => {
          fail(db, job.id, message);
          handler.failed(job, message);
        });
      }
    }
    return true;
  }

  return { processNext };
}
