import { and, asc, desc, eq, gt, isNotNull, isNull } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import { chapters, jobs, modelTestResults, modelTests, novels } from './db/schema';
import { enqueue } from './jobs/queue';
import { canTranslate } from './rights';
import type { Hue } from './theme';

export const MAX_MODELS = 3;

export interface ModelTestView {
  novelId: number;
  novelTitle: string;
  hue: Hue;
  number: number;
  titleSrc: string;
  source: string[];
  results: {
    id: number;
    model: string;
    title: string | null;
    paragraphs: string[] | null;
    error: string | null;
    durationMs: number | null;
    /** Menunggu batas harian direset. */
    deferred: boolean;
  }[];
  pending: boolean;
}

export function testableChapters(db: Db): { id: number; label: string }[] {
  return db
    .select({ id: chapters.id, number: chapters.number, novel: novels })
    .from(chapters)
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(and(isNotNull(chapters.paragraphsSrc), isNull(novels.deletedAt), eq(novels.allowTranslation, true)))
    .orderBy(desc(novels.id), asc(chapters.number))
    .limit(200)
    .all()
    .filter(({ novel }) => canTranslate(novel))
    .map(({ id, number, novel }) => ({ id, label: `${novel.title}, bab ${number}` }));
}

export function startModelTest(db: Db, chapterId: number, input: string[]): { id: number } | { error: string } {
  const models = [...new Set(input.map((m) => m.trim()).filter(Boolean))];
  if (models.length === 0 || models.length > MAX_MODELS) return { error: `Isi 1 sampai ${MAX_MODELS} nama model.` };
  const chapter = db
    .select({ novel: novels })
    .from(chapters)
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(and(eq(chapters.id, chapterId), isNotNull(chapters.paragraphsSrc)))
    .get();
  if (!chapter || !canTranslate(chapter.novel)) return { error: 'Pilih bab yang teksnya sudah ada dan boleh diterjemahkan.' };
  return writeTx(db, () => {
    const { id } = db.insert(modelTests).values({ chapterId, createdAt: Date.now() }).returning({ id: modelTests.id }).get();
    for (const model of models) {
      const result = db.insert(modelTestResults).values({ testId: id, model }).returning({ id: modelTestResults.id }).get();
      enqueue(db, { type: 'model_test', targetId: result.id, priority: 0 });
    }
    return { id };
  });
}

export function getModelTest(db: Db, id: number, now: Date): ModelTestView | null {
  const row = db
    .select({ chapter: chapters, novel: novels })
    .from(modelTests)
    .innerJoin(chapters, eq(chapters.id, modelTests.chapterId))
    .innerJoin(novels, eq(novels.id, chapters.novelId))
    .where(eq(modelTests.id, id))
    .get();
  if (!row) return null;
  const waiting = new Set(
    db
      .select({ id: jobs.targetId })
      .from(jobs)
      .where(and(eq(jobs.type, 'model_test'), eq(jobs.status, 'queued'), gt(jobs.runAfter, now.getTime())))
      .all()
      .map((j) => j.id),
  );
  const results = db
    .select()
    .from(modelTestResults)
    .where(eq(modelTestResults.testId, id))
    .orderBy(asc(modelTestResults.id))
    .all()
    .map(({ testId: _testId, ...r }) => ({ ...r, deferred: waiting.has(r.id) }));
  return {
    novelId: row.novel.id,
    novelTitle: row.novel.title,
    hue: row.novel.hue,
    number: row.chapter.number,
    titleSrc: row.chapter.titleSrc,
    source: row.chapter.paragraphsSrc ?? [],
    results,
    pending: results.some((r) => !r.paragraphs && !r.error),
  };
}
