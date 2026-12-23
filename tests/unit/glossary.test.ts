import { beforeEach, expect, test } from 'vitest';
import type { Db } from '@/lib/db/client';
import { glossaryTerms } from '@/lib/db/schema';
import { dropTerm, listGlossary, putTerm } from '@/lib/glossary';
import { seedNovel, testDb } from '../helpers/db';

let db: Db;
let novelId: number;
beforeEach(() => {
  db = testDb();
  novelId = seedNovel(db);
});
const terms = (id = novelId) => listGlossary(db, id).map((t) => [t.source, t.target, t.kind, t.locked]);

test('istilah dirapikan, dikunci, dan jenis yang tidak dikenal menjadi lainnya', () => {
  expect(putTerm(db, novelId, null, { source: '  Sword   Saint ', target: 'Pendekar  Pedang', kind: 'jurus' })).toEqual({ ok: true });
  expect(putTerm(db, novelId, null, { source: 'Gate', target: 'Gerbang', kind: 'aneh' })).toEqual({ ok: true });
  expect(terms()).toEqual([
    ['Sword Saint', 'Pendekar Pedang', 'jurus', true],
    ['Gate', 'Gerbang', 'lainnya', true],
  ]);
});

test('isian kosong, istilah ganda, dan karya yang tidak ada ditolak', () => {
  putTerm(db, novelId, null, { source: 'Gate', target: 'Gerbang', kind: 'tempat' });
  expect(putTerm(db, novelId, null, { source: ' ', target: 'x', kind: 'tempat' })).toHaveProperty('error');
  expect(putTerm(db, novelId, null, { source: 'gate', target: 'Pintu', kind: 'tempat' })).toEqual({ error: '“gate” sudah ada di daftar.' });
  expect(putTerm(db, 999, null, { source: 'Gate', target: 'Gerbang', kind: 'tempat' })).toEqual({ error: 'Karya tidak ditemukan.' });
  expect(terms()).toHaveLength(1);
});

test('mengubah istilah dari AI menguncinya, dan karya lain tidak ikut berubah', () => {
  const other = seedNovel(db, 'lain');
  const [mine] = db
    .insert(glossaryTerms)
    .values([
      { novelId, source: 'Mara', target: 'Mara', kind: 'tokoh' },
      { novelId: other, source: 'Mara', target: 'Mara', kind: 'tokoh' },
    ])
    .returning()
    .all();
  expect(putTerm(db, other, mine!.id, { source: 'Salah', target: 'Karya', kind: 'tokoh' })).toEqual({ ok: true });
  expect(putTerm(db, novelId, mine!.id, { source: 'Mara', target: 'Mara Vell', kind: 'tokoh' })).toEqual({ ok: true });
  expect(terms()).toEqual([['Mara', 'Mara Vell', 'tokoh', true]]);
  expect(terms(other)).toEqual([['Mara', 'Mara', 'tokoh', false]]);
  dropTerm(db, other, mine!.id);
  expect(terms()).toHaveLength(1);
  dropTerm(db, novelId, mine!.id);
  expect(terms()).toEqual([]);
});
