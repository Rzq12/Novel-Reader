import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { laneState, type Lane } from '../db/schema';

export type LaneState = typeof laneState.$inferSelect;

export function getLane(db: Db, lane: Lane): LaneState {
  const row = db.select().from(laneState).where(eq(laneState.lane, lane)).get();
  return row ?? { lane, pausedUntil: 0, needsAction: false, notice: null, lastRequestAt: 0 };
}

export function updateLane(db: Db, lane: Lane, patch: Partial<Omit<LaneState, 'lane'>>): void {
  db.insert(laneState).values({ lane, ...patch }).onConflictDoUpdate({ target: laneState.lane, set: patch }).run();
}

/** Menghentikan jalur sampai pemilik bertindak. */
export const stopLane = (db: Db, lane: Lane, notice: string): void => updateLane(db, lane, { needsAction: true, notice });

export const resumeLane = (db: Db, lane: Lane): void =>
  updateLane(db, lane, { needsAction: false, notice: null, pausedUntil: 0 });
