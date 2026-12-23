import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { hashPassword } from '@/lib/auth/password';
import { createSession, readSession } from '@/lib/auth/session';
import { checkLogin, syncAdminPassword } from '@/lib/auth/users';
import { listLibrary } from '@/lib/catalog';
import { openDb } from '@/lib/db/client';
import { chapters, jobs, novels, readingHistory, readingProgress, translations } from '@/lib/db/schema';
import { getChapterPage } from '@/lib/reading-page';
import { OWNER, seedUser, T0 } from '../helpers/db';

let dir: string;
let file: string;

/** Folder migrasi yang hanya berisi versi pertama, seperti di server sebelum pembaruan ini. */
function oldMigrations(): string {
  const folder = path.join(dir, 'drizzle-lama');
  mkdirSync(path.join(folder, 'meta'), { recursive: true });
  cpSync('drizzle/0000_init.sql', path.join(folder, '0000_init.sql'));
  const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as { entries: unknown[] };
  writeFileSync(path.join(folder, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }));
  return folder;
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'novel-migrasi-'));
  file = path.join(dir, 'novel.db');
  openDb(file, oldMigrations()).$client.close();
  const old = new Database(file);
  const at = T0.getTime();
  const novel = old.prepare("insert into novels (title, synopsis, source_type, source_url, hue, created_at) values (?, ?, 'hangulplanet', ?, 'nila', ?)");
  novel.run('Novel Lama', 'Sinopsis lama.', 'https://hangulplanet.com/novel/novel-lama', at);
  novel.run('Belum Dibaca', '', 'https://hangulplanet.com/novel/belum-dibaca', at);
  const chapter = old.prepare('insert into chapters (novel_id, number, title_src, title_id, url, paragraphs_src, paragraphs_id, model, translated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  chapter.run(1, 1, 'One', 'Satu', 'https://hangulplanet.com/novel/novel-lama/chapter-1', '["First.","Second."]', '["Pertama.","Kedua."]', 'model-a', at);
  chapter.run(1, 2, 'Two', null, 'https://hangulplanet.com/novel/novel-lama/chapter-2', null, null, null, null);
  old.prepare('insert into glossary_terms (novel_id, source, target, kind) values (1, ?, ?, ?)').run('Gate', 'Gerbang', 'tempat');
  old.prepare('insert into reading_progress (novel_id, chapter_id, paragraph, updated_at) values (1, 1, 1, ?)').run(at);
  old.prepare('insert into settings (key, value) values (?, ?)').run('adminPasswordHash', hashPassword('sandi-lama-sekali'));
  old.prepare('insert into sessions (token_hash, expires_at) values (?, ?)').run('hash-lama', at + 86_400_000);
  old.prepare("insert into jobs (type, lane, target_id, priority, status, created_at) values ('fetch_chapter', 'source', 2, 0, 'queued', ?)").run(at);
  old.prepare("insert into jobs (type, lane, target_id, priority, status, created_at) values ('refresh_novel', 'source', 1, 0, 'done', ?)").run(at);
  old.close();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test('isi database lama utuh setelah migrasi', () => {
  const db = openDb(file);
  expect(db.select().from(novels).all()).toMatchObject([
    { id: 1, title: 'Novel Lama', synopsis: 'Sinopsis lama.', kind: 'novel', externalId: 'novel-lama', sourceId: 1, visibility: 'terbit', hue: 'nila' },
    { id: 2, title: 'Belum Dibaca', externalId: 'belum-dibaca' },
  ]);
  expect(db.select().from(chapters).all()).toMatchObject([
    { id: 1, number: 1, titleId: 'Satu', paragraphsSrc: ['First.', 'Second.'], paragraphsId: ['Pertama.', 'Kedua.'], translationState: 'tinjau' },
    { id: 2, number: 2, paragraphsSrc: null, translationState: null },
  ]);
  expect(db.$client.prepare('select target from glossary_terms').pluck().all()).toEqual(['Gerbang']);
  expect(db.select().from(readingProgress).all()).toMatchObject([{ userId: 1, novelId: 1, chapterId: 1, paragraph: 1 }]);
  expect(db.select().from(readingHistory).all()).toMatchObject([{ userId: 1, chapterId: 1, day: '2026-12-23' }]);
  expect(db.select().from(translations).all()).toMatchObject([
    { chapterId: 1, version: 1, state: 'tinjau', model: 'model-a', quality: { source: 2, translated: 2, warnings: [] } },
  ]);
  expect(db.$client.pragma('foreign_key_check')).toEqual([]);
  expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
  db.$client.close();
});

test('pemilik tetap bisa masuk dengan kata sandi lama, dan sesinya tidak terputus', () => {
  const db = openDb(file);
  syncAdminPassword(db, 'sandi-lama-sekali');
  expect(checkLogin(db, 'admin', 'sandi-lama-sekali')).toEqual({ id: 1 });
  expect(db.$client.prepare('select user_id from sessions').pluck().all()).toEqual([1]);
  expect(readSession(db, createSession(db, 1, T0), T0)).toMatchObject({ role: 'admin' });
  db.$client.close();
});

test('semua novel lama tetap ada di pustaka pemilik, dan terjemahannya tetap terbaca olehnya', () => {
  const db = openDb(file);
  expect(listLibrary(db, OWNER).map((w) => w.title)).toEqual(['Novel Lama', 'Belum Dibaca']);
  expect(getChapterPage(db, OWNER, 1, 1, T0)).toMatchObject({ translation: ['Pertama.', 'Kedua.'], paragraph: 1 });
  db.$client.close();
});

test('karena izinnya belum diperiksa, pembaca lain hanya melihat metadata dan antrean lama dibatalkan', () => {
  const db = openDb(file);
  const reader = seedUser(db);
  expect(db.select().from(novels).all().map((n) => [n.rights, n.allowTranslation])).toEqual([
    ['belum_diverifikasi', false],
    ['belum_diverifikasi', false],
  ]);
  expect(getChapterPage(db, reader, 1, 1, T0)).toMatchObject({
    source: null,
    translation: null,
    titleId: null,
    review: null,
    sourceUrl: 'https://hangulplanet.com/novel/novel-lama/chapter-1',
    status: { state: 'terkunci' },
  });
  expect(db.select().from(jobs).all().map((j) => j.type)).toEqual(['refresh_novel']);
  db.$client.close();
});

test('salinan utuh dibuat sebelum migrasi, dan membuka lagi tidak mengulang apa pun', () => {
  openDb(file).$client.close();
  const copy = path.join(dir, 'backups', 'pra-migrasi-1.db');
  expect(existsSync(copy)).toBe(true);
  const saved = new Database(copy, { readonly: true });
  expect(saved.prepare('select source_type from novels').pluck().all()).toEqual(['hangulplanet', 'hangulplanet']);
  saved.close();
  const db = openDb(file);
  expect(db.select().from(novels).all()).toHaveLength(2);
  db.$client.close();
});
