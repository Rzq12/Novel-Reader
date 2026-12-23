import { and, asc, eq, inArray, isNotNull, lte, ne, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { chapters, jobs, type JobType, type Lane } from '../db/schema';

export type Job = typeof jobs.$inferSelect;

const LANES: Record<JobType, Lane> = {
  import_novel: 'source',
  refresh_novel: 'source',
  fetch_chapter: 'source',
  translate_chapter: 'ai',
  model_test: 'ai',
};

export interface NewJob {
  type: JobType;
  targetId: number;
  /** 0 paling dulu. */
  priority: number;
  payload?: Record<string, unknown>;
}

export const isActive = inArray(jobs.status, ['queued', 'running']);

/** Menambah pekerjaan. Kalau yang sama masih aktif, id lamanya dikembalikan. */
export function enqueue(db: Db, job: NewJob, now = new Date()): number {
  return db.transaction(
    (tx) => {
      const active = tx
        .select({ id: jobs.id, priority: jobs.priority })
        .from(jobs)
        .where(and(eq(jobs.type, job.type), eq(jobs.targetId, job.targetId), isActive))
        .get();
      if (active) {
        if (job.priority < active.priority)
          tx.update(jobs).set({ priority: job.priority }).where(eq(jobs.id, active.id)).run();
        return active.id;
      }
      return tx
        .insert(jobs)
        .values({ ...job, lane: LANES[job.type], createdAt: now.getTime() })
        .returning({ id: jobs.id })
        .get().id;
    },
    { behavior: 'immediate' },
  );
}

/**
 * Mengambil pekerjaan berikutnya. Terjemahan dilewati selama teks aslinya belum ada.
 * `skip` dipakai kalau satu jenis pekerjaan belum bisa dijalankan.
 */
export function claimNext(db: Db, lane: Lane, now: Date, skip?: JobType): Job | null {
  return db.transaction(
    (tx) => {
      const row = tx
        .select({ job: jobs })
        .from(jobs)
        .leftJoin(
          chapters,
          and(inArray(jobs.type, ['fetch_chapter', 'translate_chapter']), eq(chapters.id, jobs.targetId)),
        )
        .where(
          and(
            eq(jobs.lane, lane),
            eq(jobs.status, 'queued'),
            lte(jobs.runAfter, now.getTime()),
            skip && ne(jobs.type, skip),
            or(ne(jobs.type, 'translate_chapter'), isNotNull(chapters.paragraphsSrc)),
          ),
        )
        .orderBy(asc(jobs.priority), asc(chapters.number), asc(jobs.id))
        .limit(1)
        .get();
      if (!row) return null;
      return tx.update(jobs).set({ status: 'running' }).where(eq(jobs.id, row.job.id)).returning().get();
    },
    { behavior: 'immediate' },
  );
}

export const complete = (db: Db, id: number): void =>
  void db.update(jobs).set({ status: 'done', error: null }).where(eq(jobs.id, id)).run();

export const fail = (db: Db, id: number, message: string): void =>
  void db.update(jobs).set({ status: 'failed', error: message }).where(eq(jobs.id, id)).run();

export const defer = (db: Db, id: number, runAfter: Date): void =>
  void db.update(jobs).set({ status: 'queued', runAfter: runAfter.getTime() }).where(eq(jobs.id, id)).run();

/** Pekerjaan yang ditunda, misalnya karena batas harian, boleh dicoba sekarang. */
export const releaseDeferred = (db: Db, lane: Lane): void =>
  void db.update(jobs).set({ runAfter: 0 }).where(and(eq(jobs.lane, lane), eq(jobs.status, 'queued'))).run();

/** Dipanggil saat worker menyala: pekerjaan yang terputus dikerjakan ulang. */
export const requeueRunning = (db: Db): number =>
  db.update(jobs).set({ status: 'queued' }).where(eq(jobs.status, 'running')).run().changes;

/** Menggagalkan pekerjaan aktif yang tidak bisa lagi dikerjakan. */
export const failActive = (db: Db, type: JobType, targetId: number, message: string): void =>
  void db
    .update(jobs)
    .set({ status: 'failed', error: message })
    .where(and(eq(jobs.type, type), eq(jobs.targetId, targetId), isActive))
    .run();
