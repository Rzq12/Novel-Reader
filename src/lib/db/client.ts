import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getEnv } from '../env';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const MIGRATIONS = path.join(process.cwd(), 'drizzle');

/** Membuka database dan menjalankan migrasi. */
export function openDb(file: string, migrationsFolder = MIGRATIONS): Db {
  const sqlite = new Database(file);
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite, { schema });
  const done = pendingFrom(sqlite, migrationsFolder);
  if (done !== null) {
    if (done > 0 && file !== ':memory:') backupBeforeMigration(sqlite, file, done);
    // Migrasi yang mengganti tabel induk akan menghapus isi tabel anaknya kalau kunci asing menyala.
    sqlite.pragma('foreign_keys = OFF');
    migrate(db, { migrationsFolder });
    const broken = sqlite.pragma('foreign_key_check') as unknown[];
    if (broken.length > 0) throw new Error(`Migrasi meninggalkan ${broken.length} baris tanpa induk.`);
  }
  sqlite.pragma('foreign_keys = ON');
  return db;
}

/** Jumlah migrasi yang sudah berjalan kalau masih ada yang menunggu, atau null kalau sudah lengkap. */
function pendingFrom(sqlite: Database.Database, folder: string): number | null {
  const journal = JSON.parse(readFileSync(path.join(folder, 'meta/_journal.json'), 'utf8')) as { entries: unknown[] };
  const known = sqlite.prepare("select 1 from sqlite_master where name = '__drizzle_migrations'").get();
  const done = known ? (sqlite.prepare('select count(*) from __drizzle_migrations').pluck().get() as number) : 0;
  return done < journal.entries.length ? done : null;
}

/** Salinan utuh sebelum susunan tabel diubah. Tidak ikut dibersihkan oleh backup harian. */
function backupBeforeMigration(sqlite: Database.Database, file: string, version: number): void {
  const dir = path.join(path.dirname(file), 'backups');
  const target = path.join(dir, `pra-migrasi-${version}.db`);
  if (existsSync(target)) return;
  mkdirSync(dir, { recursive: true });
  sqlite.prepare('vacuum into ?').run(target);
}

/** Transaksi yang menulis. Mengunci sejak awal, supaya baca lalu tulis tidak gagal saat proses lain ikut menulis. */
export const writeTx = <T>(db: Db, run: () => T): T => db.transaction(run, { behavior: 'immediate' });

const holder = globalThis as { __novelDb?: Db };

/** Koneksi bersama untuk proses web. */
export function getDb(): Db {
  holder.__novelDb ??= openDb(path.join(getEnv().DATA_DIR, 'novel.db'));
  return holder.__novelDb;
}
