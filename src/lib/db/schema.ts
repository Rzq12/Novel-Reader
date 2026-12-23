import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { Hue } from '../theme';

/** Semua waktu disimpan sebagai milidetik epoch. */

export type Role = 'admin' | 'pembaca';

export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Selalu huruf kecil. */
    username: text('username').notNull().unique(),
    email: text('email'),
    displayName: text('display_name').notNull(),
    role: text('role').$type<Role>().notNull().default('pembaca'),
    /** Kosong berarti akun ini belum bisa dipakai masuk. */
    passwordHash: text('password_hash'),
    disabledAt: integer('disabled_at'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('users_email').on(t.email)],
);

export const sessions = sqliteTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
  },
  (t) => [index('sessions_user').on(t.userId)],
);

export const userPreferences = sqliteTable('user_preferences', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  value: text('value', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  updatedAt: integer('updated_at').notNull(),
});

/** Asal karya. Izin di sini berlaku untuk situsnya, izin per karya ada di `novels.rights`. */
export const contentSources = sqliteTable('content_sources', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  baseUrl: text('base_url'),
  /** Punya pengambil otomatis di aplikasi ini. */
  automatic: integer('automatic', { mode: 'boolean' }).notNull().default(false),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  /** Hasil pemeriksaan API, lisensi, dan ketentuan penggunaan. */
  terms: text('terms').notNull().default(''),
  reviewedAt: integer('reviewed_at'),
  createdAt: integer('created_at').notNull(),
});

/** Berkas gambar yang sudah dibuat ulang oleh server. Berkasnya ada di `DATA_DIR/media/<hash>`. */
export const images = sqliteTable('images', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** SHA-256 berkas yang diunggah. Berkas yang sama hanya disimpan sekali. */
  hash: text('hash').notNull().unique(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  bytes: integer('bytes').notNull(),
  origin: text('origin').notNull().default(''),
  license: text('license').notNull().default(''),
  uploadedBy: integer('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: integer('created_at').notNull(),
});

export type Kind = 'novel' | 'komik';
export type WorkStatus = 'berjalan' | 'tamat' | 'hiatus' | 'dihentikan';
export type Visibility = 'draf' | 'terbit';
/** Dasar penggunaan isi karya. Hanya tiga yang terakhir yang membolehkan isi disimpan dan ditampilkan. */
export type Rights = 'belum_diverifikasi' | 'tautan_saja' | 'berizin' | 'milik_sendiri' | 'domain_publik';

/** Novel dan komik. Keduanya berbagi metadata, bab, penanda, dan riwayat, jadi dibedakan lewat `kind`. */
export const novels = sqliteTable(
  'novels',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    kind: text('kind').$type<Kind>().notNull().default('novel'),
    title: text('title').notNull(),
    titleAlt: text('title_alt'),
    titleOriginal: text('title_original'),
    synopsis: text('synopsis').notNull(),
    publisher: text('publisher'),
    /** Bahasa teks asli di `chapters.paragraphsSrc`. */
    language: text('language').notNull().default('en'),
    status: text('status').$type<WorkStatus>(),
    releaseYear: integer('release_year'),
    hue: text('hue').$type<Hue>().notNull(),
    coverId: integer('cover_id').references(() => images.id, { onDelete: 'set null' }),
    sourceId: integer('source_id').references(() => contentSources.id, { onDelete: 'set null' }),
    /** Pengenal tetap di sumbernya, dipakai untuk mencegah karya ganda. */
    externalId: text('external_id'),
    sourceUrl: text('source_url').unique(),
    rights: text('rights').$type<Rights>().notNull().default('belum_diverifikasi'),
    /** Bukti izin, misalnya tanggal surel dari pemegang hak. */
    rightsNote: text('rights_note').notNull().default(''),
    license: text('license').notNull().default(''),
    allowTranslation: integer('allow_translation', { mode: 'boolean' }).notNull().default(false),
    visibility: text('visibility').$type<Visibility>().notNull().default('draf'),
    /** Terisi kalau dipilih admin untuk Sorotan di halaman Jelajah. */
    featuredAt: integer('featured_at'),
    notice: text('notice'),
    lastCheckedAt: integer('last_checked_at'),
    publishedAt: integer('published_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull().default(0),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    uniqueIndex('novels_source_external').on(t.sourceId, t.externalId),
    index('novels_listing').on(t.visibility, t.kind, t.updatedAt),
  ],
);

export type TranslationState = 'tinjau' | 'terbit' | 'ditolak' | 'arsip';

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
    /** Halaman bab di situs asalnya. Kosong untuk bab yang diunggah sendiri. */
    url: text('url'),
    paragraphsSrc: text('paragraphs_src', { mode: 'json' }).$type<string[]>(),
    /** Terjemahan yang dipakai. Riwayat versinya ada di `translations`. */
    paragraphsId: text('paragraphs_id', { mode: 'json' }).$type<string[]>(),
    translationState: text('translation_state').$type<Extract<TranslationState, 'tinjau' | 'terbit'>>(),
    model: text('model'),
    fetchError: text('fetch_error'),
    translateError: text('translate_error'),
    translatedAt: integer('translated_at'),
    visibility: text('visibility').$type<Visibility>().notNull().default('terbit'),
    publishedAt: integer('published_at'),
    createdAt: integer('created_at').notNull().default(0),
  },
  (t) => [uniqueIndex('chapters_novel_number').on(t.novelId, t.number), index('chapters_published').on(t.publishedAt)],
);

export const chapterPages = sqliteTable(
  'chapter_pages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    chapterId: integer('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    imageId: integer('image_id')
      .notNull()
      .references(() => images.id, { onDelete: 'restrict' }),
  },
  (t) => [uniqueIndex('chapter_pages_position').on(t.chapterId, t.position), index('chapter_pages_image').on(t.imageId)],
);

export interface Quality {
  /** Jumlah paragraf asli dan hasil. */
  source: number;
  translated: number;
  /** Panjang hasil dibanding aslinya, dalam persen. */
  length: number;
  warnings: string[];
}

export const translations = sqliteTable(
  'translations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    chapterId: integer('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    language: text('language').notNull().default('id'),
    title: text('title').notNull(),
    paragraphs: text('paragraphs', { mode: 'json' }).$type<string[]>().notNull(),
    /** Alamat server AI, atau `manual` untuk hasil suntingan admin. */
    provider: text('provider').notNull(),
    model: text('model'),
    state: text('state').$type<TranslationState>().notNull().default('tinjau'),
    quality: text('quality', { mode: 'json' }).$type<Quality>().notNull(),
    reviewedBy: integer('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: integer('reviewed_at'),
    reviewNote: text('review_note').notNull().default(''),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('translations_version').on(t.chapterId, t.version), index('translations_state').on(t.state)],
);

export const genres = sqliteTable('genres', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});
export const tags = sqliteTable('tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});
/** Penulis dan ilustrator. Satu orang bisa memegang keduanya. */
export const people = sqliteTable('people', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});

const novelRef = () =>
  integer('novel_id')
    .notNull()
    .references(() => novels.id, { onDelete: 'cascade' });
const userRef = () =>
  integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });
const chapterRef = () =>
  integer('chapter_id')
    .notNull()
    .references(() => chapters.id, { onDelete: 'cascade' });

export const novelGenres = sqliteTable(
  'novel_genres',
  {
    novelId: novelRef(),
    genreId: integer('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.novelId, t.genreId] }), index('novel_genres_genre').on(t.genreId)],
);
export const novelTags = sqliteTable(
  'novel_tags',
  {
    novelId: novelRef(),
    tagId: integer('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.novelId, t.tagId] }), index('novel_tags_tag').on(t.tagId)],
);

export type Credit = 'penulis' | 'ilustrator';
export const novelPeople = sqliteTable(
  'novel_people',
  {
    novelId: novelRef(),
    personId: integer('person_id')
      .notNull()
      .references(() => people.id, { onDelete: 'cascade' }),
    role: text('role').$type<Credit>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.novelId, t.personId, t.role] }), index('novel_people_person').on(t.personId)],
);

export type TermKind = 'tokoh' | 'tempat' | 'jurus' | 'lainnya';

export const glossaryTerms = sqliteTable(
  'glossary_terms',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: novelRef(),
    source: text('source').notNull(),
    target: text('target').notNull(),
    kind: text('kind').$type<TermKind>().notNull(),
    note: text('note').notNull().default(''),
    locked: integer('locked', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [uniqueIndex('glossary_novel_source').on(t.novelId, sql`lower(${t.source})`)],
);

/** Bacaan terakhir tiap pengguna di tiap karya. */
export const readingProgress = sqliteTable(
  'reading_progress',
  {
    userId: userRef(),
    novelId: novelRef(),
    chapterId: chapterRef(),
    /** Nomor paragraf untuk novel, nomor halaman untuk komik. Mulai dari 0. */
    paragraph: integer('paragraph').notNull(),
    /** Bab ini sudah dibaca sampai bawah. */
    finished: integer('finished', { mode: 'boolean' }).notNull().default(false),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.novelId] }),
    index('reading_progress_novel').on(t.novelId),
    index('reading_progress_recent').on(t.userId, t.updatedAt),
  ],
);

/** Satu baris per bab per hari (WIB). */
export const readingHistory = sqliteTable(
  'reading_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: userRef(),
    novelId: novelRef(),
    chapterId: chapterRef(),
    day: text('day').notNull(),
    openedAt: integer('opened_at').notNull(),
    lastAt: integer('last_at').notNull(),
    seconds: integer('seconds').notNull().default(0),
  },
  (t) => [
    uniqueIndex('reading_history_day').on(t.userId, t.chapterId, t.day),
    index('reading_history_recent').on(t.userId, t.lastAt),
  ],
);

/** Karya yang disimpan ke pustaka pengguna. */
export const novelBookmarks = sqliteTable(
  'novel_bookmarks',
  { userId: userRef(), novelId: novelRef(), createdAt: integer('created_at').notNull() },
  (t) => [primaryKey({ columns: [t.userId, t.novelId] }), index('novel_bookmarks_novel').on(t.novelId)],
);

export const chapterBookmarks = sqliteTable(
  'chapter_bookmarks',
  {
    userId: userRef(),
    chapterId: chapterRef(),
    paragraph: integer('paragraph').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.chapterId] })],
);

export type ImportStatus = 'antre' | 'berjalan' | 'tinjau' | 'selesai' | 'ditolak' | 'gagal';
export type ImportKind = 'metadata' | 'teks' | 'gambar';

/** Metadata yang ditemukan pengimpor. Kolom yang tidak ada di sumbernya dikosongkan, tidak ditebak. */
export interface ImportDraft {
  title: string;
  titleAlt: string | null;
  titleOriginal: string | null;
  synopsis: string;
  authors: string[];
  artists: string[];
  genres: string[];
  tags: string[];
  status: WorkStatus | null;
  releaseYear: number | null;
  chapters: { number: number; title: string; url: string }[];
  skipped: number;
}

export const importJobs = sqliteTable(
  'import_jobs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    kind: text('kind').$type<ImportKind>().notNull(),
    sourceId: integer('source_id').references(() => contentSources.id, { onDelete: 'set null' }),
    externalId: text('external_id'),
    url: text('url'),
    label: text('label').notNull(),
    status: text('status').$type<ImportStatus>().notNull().default('antre'),
    done: integer('done').notNull().default(0),
    total: integer('total').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    draft: text('draft', { mode: 'json' }).$type<ImportDraft>(),
    error: text('error'),
    novelId: integer('novel_id').references(() => novels.id, { onDelete: 'set null' }),
    chapterId: integer('chapter_id').references(() => chapters.id, { onDelete: 'set null' }),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedBy: integer('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('import_jobs_recent').on(t.status, t.id),
    uniqueIndex('import_jobs_open')
      .on(t.sourceId, t.externalId)
      .where(sql`kind = 'metadata' and status in ('antre', 'berjalan', 'tinjau')`),
  ],
);

export const importLogs = sqliteTable(
  'import_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    importId: integer('import_id')
      .notNull()
      .references(() => importJobs.id, { onDelete: 'cascade' }),
    level: text('level').$type<'info' | 'peringatan' | 'galat'>().notNull(),
    message: text('message').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('import_logs_import').on(t.importId)],
);

export type Lane = 'source' | 'ai';
export type JobType = 'import_novel' | 'refresh_novel' | 'fetch_chapter' | 'translate_chapter' | 'model_test';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export const jobs = sqliteTable(
  'jobs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    type: text('type').$type<JobType>().notNull(),
    lane: text('lane').$type<Lane>().notNull(),
    /** Impor, novel, bab, atau hasil uji model, tergantung jenisnya. */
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

/** Percobaan yang dibatasi per alamat: login yang gagal dan pendaftaran. */
export const loginAttempts = sqliteTable(
  'login_attempts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    scope: text('scope').$type<'masuk' | 'daftar'>().notNull().default('masuk'),
    ip: text('ip').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('login_attempts_at').on(t.at)],
);

export const modelTests = sqliteTable('model_tests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chapterId: chapterRef(),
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
