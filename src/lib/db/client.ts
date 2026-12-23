import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getEnv } from '../env';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

/** Membuka database dan menjalankan migrasi. */
export function openDb(file: string): Db {
  const sqlite = new Database(file);
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  return db;
}

/** Transaksi yang menulis. Mengunci sejak awal, supaya baca lalu tulis tidak gagal saat proses lain ikut menulis. */
export const writeTx = <T>(db: Db, run: () => T): T => db.transaction(run, { behavior: 'immediate' });

const holder = globalThis as { __novelDb?: Db };

/** Koneksi bersama untuk proses web. */
export function getDb(): Db {
  holder.__novelDb ??= openDb(path.join(getEnv().DATA_DIR, 'novel.db'));
  return holder.__novelDb;
}
