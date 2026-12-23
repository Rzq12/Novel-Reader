import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { chapters, glossaryTerms, jobs, novels, translations } from '@/lib/db/schema';
import { getChapterPage } from '@/lib/reading-page';
import {
  addTranslation,
  assess,
  listReviews,
  publishClean,
  publishTranslation,
  rejectTranslation,
  requestAll,
  requestTranslation,
} from '@/lib/translations';
import { OWNER, seedChapters, seedNovel, seedUser, T0, testDb } from '../helpers/db';

let db: Db;
let novel: number;
let ids: Map<number, number>;
let reader: ReturnType<typeof seedUser>;
beforeEach(() => {
  db = testDb();
  reader = seedUser(db);
  novel = seedNovel(db);
  ids = seedChapters(db, novel, [1, 2]);
  db.update(chapters).set({ paragraphsSrc: ['The gate opened.', 'He walked in.'] }).run();
});
const id = (n: number) => ids.get(n)!;
const draft = (paragraphs = ['Gerbang terbuka.', 'Dia masuk.'], title = 'Gerbang') => ({ title, paragraphs, provider: 'ai.contoh', model: 'm' });
const add = (n: number, paragraphs?: string[]) => addTranslation(db, id(n), draft(paragraphs), T0);
const seen = (n = 1) => getChapterPage(db, reader, novel, n, T0)!;

test('pembaca baru melihat terjemahan setelah disetujui, admin melihatnya sejak awal', () => {
  const version = add(1);
  expect(seen()).toMatchObject({ translation: null, titleId: null, status: { state: 'asli' } });
  expect(getChapterPage(db, OWNER, novel, 1, T0)).toMatchObject({ translation: ['Gerbang terbuka.', 'Dia masuk.'], review: { id: version, allowed: true } });
  expect(publishTranslation(db, version, OWNER.id, T0)).toEqual({ ok: true });
  expect(seen()).toMatchObject({ translation: ['Gerbang terbuka.', 'Dia masuk.'], titleId: 'Gerbang', status: { state: 'diterjemahkan' } });
});

test('versi baru tidak mengganti versi terbit sampai disetujui, dan versi lama diarsipkan', () => {
  publishTranslation(db, add(1), OWNER.id, T0);
  const second = add(1, ['Gerbang itu terbuka.', 'Ia masuk.']);
  expect(seen().translation![0]).toBe('Gerbang terbuka.');
  publishTranslation(db, second, OWNER.id, T0);
  expect(seen().translation![0]).toBe('Gerbang itu terbuka.');
  expect(db.select().from(translations).all().map((t) => [t.version, t.state])).toEqual([
    [1, 'arsip'],
    [2, 'terbit'],
  ]);
});

test('terjemahan yang tidak lengkap tidak bisa diterbitkan', () => {
  expect(publishTranslation(db, add(1, ['Gerbang terbuka.']), OWNER.id, T0)).toHaveProperty('error');
  expect(publishTranslation(db, add(1, ['Gerbang terbuka.', ' ']), OWNER.id, T0)).toHaveProperty('error');
  expect(seen().translation).toBeNull();
});

test('tanpa izin terjemahan, penerbitan dan permintaan baru ditolak', () => {
  const version = add(1);
  db.update(novels).set({ allowTranslation: false }).run();
  expect(publishTranslation(db, version, OWNER.id, T0)).toHaveProperty('error');
  expect(requestTranslation(db, id(1))).toHaveProperty('error');
  expect(requestAll(db, novel)).toHaveProperty('error');
  expect(getChapterPage(db, OWNER, novel, 1, T0)!.review!.allowed).toBe(false);
  expect(db.select().from(jobs).all()).toEqual([]);
});

test('menolak versi terbit mengembalikan bab ke teks asli tanpa menerjemahkannya lagi otomatis', () => {
  const version = add(1);
  publishTranslation(db, version, OWNER.id, T0);
  expect(rejectTranslation(db, version, OWNER.id, ' Istilah keliru ', T0)).toEqual({ ok: true });
  expect(seen()).toMatchObject({ translation: null, source: ['The gate opened.', 'He walked in.'] });
  expect(db.select().from(translations).get()).toMatchObject({ state: 'ditolak', reviewNote: 'Istilah keliru' });
  expect(db.select().from(chapters).where(eq(chapters.id, id(1))).get()!.translateError).toContain('ditolak');
  expect(publishTranslation(db, version, OWNER.id, T0)).toHaveProperty('error');
});

test('pemeriksaan mutu memberi peringatan soal jumlah, panjang, dan istilah baku', () => {
  expect(assess(['The gate opened.'], ['Gerbang terbuka.']).warnings).toEqual([]);
  expect(assess(['a', 'b'], ['a']).warnings[0]).toContain('2 asli, 1 hasil');
  expect(assess(['Kalimat yang cukup panjang untuk diukur.'], ['Pendek.']).warnings[0]).toContain('%');
  expect(assess(['Seoul was cold.'], ['Kota itu dingin.'], [{ source: 'Seoul', target: 'Seoul' }]).warnings[0]).toContain('Seoul');
});

test('setujui semua hanya menyentuh yang tanpa peringatan', () => {
  db.insert(glossaryTerms).values({ novelId: novel, source: 'gate', target: 'Gerbang', kind: 'tempat' }).run();
  add(1);
  add(2, ['Pintu itu terbuka.', 'Dia masuk.']);
  expect(listReviews(db).map((r) => [r.number, r.quality.warnings.length])).toEqual([
    [1, 0],
    [2, 1],
  ]);
  expect(publishClean(db, novel, OWNER.id, T0)).toEqual({ published: 1, left: 1 });
  expect(seen(1).translation).not.toBeNull();
  expect(seen(2).translation).toBeNull();
});

test('menerjemahkan semua hanya mengantrekan bab yang belum punya terjemahan', () => {
  add(1);
  expect(requestAll(db, novel)).toEqual({ queued: 1 });
  expect(requestTranslation(db, id(1))).toEqual({ ok: true });
  expect(db.select().from(jobs).all().map((j) => [j.targetId, j.payload])).toEqual([
    [id(2), null],
    [id(1), { again: true }],
  ]);
});
