import { and, desc, eq, isNotNull, lt } from 'drizzle-orm';
import { TAIL, translateChapter } from '../lib/ai/translate';
import type { AiConfig } from '../lib/ai/client';
import { writeTx, type Db } from '../lib/db/client';
import { chapters, glossaryTerms, modelTestResults, modelTests, novels, type JobType } from '../lib/db/schema';
import { addChapterLinks, fillMetadata, getImport, markImport } from '../lib/imports';
import { failActive, type Job } from '../lib/jobs/queue';
import { reserveQuota } from '../lib/jobs/quota';
import { canTranslate, canUseContent, NO_CONTENT, NO_TRANSLATION } from '../lib/rights';
import { getApiKey, getSettings } from '../lib/settings';
import type { SourceClient } from '../lib/sources/hangulplanet/client';
import { parseChapter, parseChapterList, parseNovel, type ListedChapter } from '../lib/sources/hangulplanet/parse';
import { addTranslation } from '../lib/translations';

export interface WorkerDeps {
  db: Db;
  secret: string;
  source: SourceClient;
  now: () => Date;
  signal?: AbortSignal;
}

/** Batas harian tercapai. Pekerjaan dilanjutkan besok. */
export class QuotaError extends Error {}
/** Izin karya belum dicatat atau sudah dicabut setelah pekerjaan ini masuk antrean. */
export class RightsError extends Error {}

export interface Handler {
  run(job: Job): Promise<void>;
  /** Mencatat kegagalan yang tidak akan membaik dengan sendirinya. */
  failed(job: Job, message: string): void;
}

const MAX_LIST_PAGES = 200;

export function createHandlers(deps: WorkerDeps): Record<JobType, Handler> {
  const { db, secret, source, now, signal } = deps;

  const aiConfig = (): AiConfig => ({ baseUrl: getSettings(db).baseUrl, apiKey: getApiKey(db, secret) ?? '' });
  const chapterOf = (job: Job) => db.select().from(chapters).where(eq(chapters.id, job.targetId)).get();
  const termsOf = (novelId: number) =>
    db.select().from(glossaryTerms).where(eq(glossaryTerms.novelId, novelId)).all();
  const spendQuota = (job: Job) => {
    if (!reserveQuota(db, job.id, getSettings(db).dailyLimit, now())) throw new QuotaError('Batas harian tercapai.');
  };

  const workOf = (novelId: number) => db.select().from(novels).where(eq(novels.id, novelId)).get();

  /** Metadata dan seluruh tautan bab dari halaman novel. Isi bab tidak ikut diambil. */
  const readListing = async (url: string, onPage?: (done: number, total: number) => void) => {
    const first = await source.get(url);
    const info = parseNovel(first);
    const found: ListedChapter[] = [];
    let skipped = 0;
    let pages = info.listPages;
    for (let page = 1; page <= Math.min(pages, MAX_LIST_PAGES); page++) {
      const html = page === 1 ? first : await source.get(`${url}?cpage=${page}`);
      pages = Math.max(pages, parseNovel(html).listPages);
      const list = parseChapterList(html);
      found.push(...list.chapters);
      skipped += list.skipped;
      onPage?.(page, Math.min(pages, MAX_LIST_PAGES));
    }
    const { listPages: _, ...metadata } = info;
    return { metadata, found, skipped };
  };

  return {
    import_novel: {
      async run(job) {
        const item = getImport(db, job.targetId);
        if (!item?.url || (item.status !== 'antre' && item.status !== 'berjalan')) return;
        markImport.running(db, item.id, now());
        const { metadata, found, skipped } = await readListing(item.url, (done, total) =>
          markImport.progress(db, item.id, done, total, now()),
        );
        const unique = [...new Map(found.map((c) => [c.number, c])).values()].sort((a, b) => a.number - b.number);
        markImport.ready(db, item.id, { ...metadata, releaseYear: null, chapters: unique, skipped }, now());
      },
      failed: (job, message) => markImport.failed(db, job.targetId, message, now()),
    },

    refresh_novel: {
      async run(job) {
        const novel = workOf(job.targetId);
        if (!novel?.sourceUrl) return;
        const { metadata, found, skipped } = await readListing(novel.sourceUrl);
        const notice =
          found.length === 0
            ? 'Belum ada bab yang bisa dibaca gratis di HangulPlanet.'
            : skipped > 0
              ? `${skipped} bab dilewati karena format alamatnya tidak dikenal.`
              : null;
        writeTx(db, () => {
          const added = addChapterLinks(db, novel.id, found, now());
          fillMetadata(db, novel.id, metadata);
          db.update(novels)
            .set({ notice, lastCheckedAt: now().getTime(), ...(added > 0 && { updatedAt: now().getTime() }) })
            .where(eq(novels.id, novel.id))
            .run();
        });
      },
      failed: (job, message) =>
        void db.update(novels).set({ notice: message, lastCheckedAt: now().getTime() }).where(eq(novels.id, job.targetId)).run(),
    },

    fetch_chapter: {
      async run(job) {
        const chapter = chapterOf(job);
        if (!chapter?.url || chapter.paragraphsSrc) return;
        if (!canUseContent(workOf(chapter.novelId)!)) throw new RightsError(NO_CONTENT);
        const { title, paragraphs } = parseChapter(await source.get(chapter.url));
        db.update(chapters)
          .set({ titleSrc: title || chapter.titleSrc, paragraphsSrc: paragraphs, fetchError: null })
          .where(eq(chapters.id, chapter.id))
          .run();
      },
      failed: (job, message) =>
        writeTx(db, () => {
          db.update(chapters).set({ fetchError: message }).where(eq(chapters.id, job.targetId)).run();
          failActive(db, 'translate_chapter', job.targetId, message);
        }),
    },

    translate_chapter: {
      async run(job) {
        const chapter = chapterOf(job);
        if (!chapter?.paragraphsSrc || (chapter.paragraphsId && job.payload?.again !== true)) return;
        if (!canTranslate(workOf(chapter.novelId)!)) throw new RightsError(NO_TRANSLATION);
        spendQuota(job);
        const { mainModel, backupModel, style, baseUrl } = getSettings(db);
        const previous = db
          .select({ paragraphs: chapters.paragraphsId })
          .from(chapters)
          .where(
            and(
              eq(chapters.novelId, chapter.novelId),
              lt(chapters.number, chapter.number),
              isNotNull(chapters.paragraphsId),
            ),
          )
          .orderBy(desc(chapters.number))
          .limit(1)
          .get();
        const result = await translateChapter(
          aiConfig(),
          [mainModel, backupModel].filter((m): m is string => m !== null),
          {
            title: chapter.titleSrc,
            paragraphs: chapter.paragraphsSrc,
            terms: termsOf(chapter.novelId),
            previousTail: previous?.paragraphs?.slice(-TAIL) ?? [],
            style,
          },
          signal,
        );
        writeTx(db, () => {
          const { title, paragraphs, model } = result;
          addTranslation(db, chapter.id, { title, paragraphs, model, provider: new URL(baseUrl).host }, now());
          for (const term of result.terms)
            db.insert(glossaryTerms).values({ ...term, novelId: chapter.novelId }).onConflictDoNothing().run();
        });
      },
      failed: (job, message) =>
        void db.update(chapters).set({ translateError: message }).where(eq(chapters.id, job.targetId)).run(),
    },

    model_test: {
      async run(job) {
        const row = db
          .select({ model: modelTestResults.model, chapter: chapters, novel: novels })
          .from(modelTestResults)
          .innerJoin(modelTests, eq(modelTests.id, modelTestResults.testId))
          .innerJoin(chapters, eq(chapters.id, modelTests.chapterId))
          .innerJoin(novels, eq(novels.id, chapters.novelId))
          .where(eq(modelTestResults.id, job.targetId))
          .get();
        if (!row?.chapter.paragraphsSrc) return;
        if (!canTranslate(row.novel)) throw new RightsError(NO_TRANSLATION);
        spendQuota(job);
        const started = now().getTime();
        const { title, paragraphs } = await translateChapter(
          aiConfig(),
          [row.model],
          {
            title: row.chapter.titleSrc,
            paragraphs: row.chapter.paragraphsSrc,
            terms: termsOf(row.chapter.novelId),
            previousTail: [],
            style: getSettings(db).style,
          },
          signal,
        );
        db.update(modelTestResults)
          .set({ title, paragraphs, error: null, durationMs: now().getTime() - started })
          .where(eq(modelTestResults.id, job.targetId))
          .run();
      },
      failed: (job, message) =>
        void db.update(modelTestResults).set({ error: message }).where(eq(modelTestResults.id, job.targetId)).run(),
    },
  };
}
