import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { Hue } from '../theme';

/** Semua waktu disimpan sebagai milidetik epoch. */

export const novels = sqliteTable('novels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  synopsis: text('synopsis').notNull(),
  sourceType: text('source_type').$type<'hangulplanet'>().notNull(),
  sourceUrl: text('source_url').notNull().unique(),
  hue: text('hue').$type<Hue>().notNull(),
  notice: text('notice'),
  lastCheckedAt: integer('last_checked_at'),
  createdAt: integer('created_at').notNull(),
});

export const chapters = sqliteTable(
  'chapters',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    titleSrc: text('title_src').notNull(),
    titleId: text('title_id'),
    url: text('url').notNull(),
    paragraphsSrc: text('paragraphs_src', { mode: 'json' }).$type<string[]>(),
    paragraphsId: text('paragraphs_id', { mode: 'json' }).$type<string[]>(),
    model: text('model'),
    fetchError: text('fetch_error'),
    translateError: text('translate_error'),
    translatedAt: integer('translated_at'),
  },
  (t) => [uniqueIndex('chapters_novel_number').on(t.novelId, t.number)],
);

export type TermKind = 'tokoh' | 'tempat' | 'jurus' | 'lainnya';

export const glossaryTerms = sqliteTable(
  'glossary_terms',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    target: text('target').notNull(),
    kind: text('kind').$type<TermKind>().notNull(),
    note: text('note').notNull().default(''),
    locked: integer('locked', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [uniqueIndex('glossary_novel_source').on(t.novelId, sql`lower(${t.source})`)],
);

export const readingProgress = sqliteTable('reading_progress', {
  novelId: integer('novel_id')
    .primaryKey()
    .references(() => novels.id, { onDelete: 'cascade' }),
  chapterId: integer('chapter_id')
    .notNull()
    .references(() => chapters.id, { onDelete: 'cascade' }),
  paragraph: integer('paragraph').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export type Lane = 'source' | 'ai';
export type JobType = 'refresh_novel' | 'fetch_chapter' | 'translate_chapter' | 'model_test';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export const jobs = sqliteTable(
  'jobs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    type: text('type').$type<JobType>().notNull(),
    lane: text('lane').$type<Lane>().notNull(),
    /** Novel, bab, atau hasil uji model, tergantung jenisnya. */
    targetId: integer('target_id').notNull(),
    payload: text('payload', { mode: 'json' }).$type<Record<string, unknown>>(),
    /** Angka kecil didahulukan. */
    priority: integer('priority').notNull(),
    status: text('status').$type<JobStatus>().notNull().default('queued'),
    runAfter: integer('run_after').notNull().default(0),
    /** Tanggal WIB saat kuota dipotong untuk pekerjaan ini. */
    quotaDate: text('quota_date'),
    error: text('error'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('jobs_active')
      .on(t.type, t.targetId)
      .where(sql`status in ('queued', 'running')`),
    index('jobs_claim').on(t.lane, t.status, t.priority),
  ],
);

export const laneState = sqliteTable('lane_state', {
  lane: text('lane').$type<Lane>().primaryKey(),
  pausedUntil: integer('paused_until').notNull().default(0),
  /** Berhenti sampai pemilik bertindak. */
  needsAction: integer('needs_action', { mode: 'boolean' }).notNull().default(false),
  notice: text('notice'),
  lastRequestAt: integer('last_request_at').notNull().default(0),
});

export const dailyUsage = sqliteTable('daily_usage', {
  date: text('date').primaryKey(),
  count: integer('count').notNull().default(0),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  expiresAt: integer('expires_at').notNull(),
});

export const loginAttempts = sqliteTable(
  'login_attempts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ip: text('ip').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('login_attempts_at').on(t.at)],
);

export const modelTests = sqliteTable('model_tests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chapterId: integer('chapter_id')
    .notNull()
    .references(() => chapters.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at').notNull(),
});

export const modelTestResults = sqliteTable(
  'model_test_results',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    testId: integer('test_id')
      .notNull()
      .references(() => modelTests.id, { onDelete: 'cascade' }),
    model: text('model').notNull(),
    title: text('title'),
    paragraphs: text('paragraphs', { mode: 'json' }).$type<string[]>(),
    error: text('error'),
    durationMs: integer('duration_ms'),
  },
  (t) => [uniqueIndex('model_test_model').on(t.testId, t.model)],
);
