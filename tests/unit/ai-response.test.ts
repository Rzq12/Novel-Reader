import { expect, test } from 'vitest';
import { AiOutputError } from '@/lib/ai/client';
import { checkAgainstSource, chunk, parseResponse } from '@/lib/ai/response';

const EXPECTED = [0, 1, 2];

test('jawaban lengkap', () => {
  const { byNumber, terms } = parseResponse(
    '[0] Judul\n[1] Satu\nlanjutan\n\n[2] Dua\n===ISTILAH===\nGyges | Gyges | tokoh | laki-laki\nMana | Mana | lainnya |',
    EXPECTED,
  );
  expect([...byNumber]).toEqual([
    [0, 'Judul'],
    [1, 'Satu\nlanjutan'],
    [2, 'Dua'],
  ]);
  expect(terms).toEqual([
    { source: 'Gyges', target: 'Gyges', kind: 'tokoh', note: 'laki-laki' },
    { source: 'Mana', target: 'Mana', kind: 'lainnya', note: '' },
  ]);
});

test('pembuka dan catatan berpikir model diabaikan', () => {
  const raw = '<think>\n[1] coba dulu\n</think>\nBerikut terjemahannya:\n[0] Judul\n[1] Satu\n[2] Dua';
  expect(parseResponse(raw, EXPECTED).byNumber.get(1)).toBe('Satu');
});

test.each([
  ['nomor hilang', '[0] J\n[1] Satu'],
  ['kosong', '[0] J\n[1] Satu\n[2] '],
  ['ganda', '[0] J\n[1] A\n[1] B\n[2] C'],
  ['tak dikenal', '[0] J\n[1] A\n[2] B\n[3] C'],
  ['penolakan', 'Maaf, saya tidak bisa membantu.'],
  ['tanpa isi', ''],
])('ditolak: %s', (_, raw) => expect(() => parseResponse(raw, EXPECTED)).toThrow(AiOutputError));

test('istilah rusak tidak menggagalkan terjemahan', () => {
  const ok = '[0] J\n[1] A\n[2] B\n===ISTILAH===\n';
  expect(parseResponse(`${ok}ngawur`, EXPECTED).terms).toEqual([]);
  expect(parseResponse(`${ok}A | B | hewan | x\n | B | tokoh | x\nC | D | tempat | y`, EXPECTED).terms).toEqual([
    { source: 'C', target: 'D', kind: 'tempat', note: 'y' },
  ]);
});

const EN_20 = Array.from({ length: 20 }, (_, i) => `He walked slowly toward the old gate number ${i} that night.`);
const ID_20 = Array.from({ length: 20 }, (_, i) => `Malam itu dia berjalan pelan menuju gerbang tua nomor ${i}.`);

test('hasil yang masih Inggris ditolak', () => {
  expect(() => checkAgainstSource(EN_20, EN_20)).toThrow(AiOutputError);
  expect(() => checkAgainstSource(EN_20, [...EN_20.slice(0, 8), ...ID_20.slice(8)])).toThrow(AiOutputError);
});
test('hasil Inggris yang sedikit berbeda dari aslinya tetap ditolak', () => {
  const src = EN_20.map((text) => `“${text}” She didn’t answer…`);
  const echoed = EN_20.map((text) => `"${text.replace('slowly', 'quietly')}" She didn't answer...`);
  expect(() => checkAgainstSource(src, echoed)).toThrow('belum diterjemahkan');
  expect(() => checkAgainstSource(src, [...echoed.slice(0, 8), ...ID_20.slice(8).map((t) => `${t} Dia tidak menjawab.`)])).toThrow(AiOutputError);
});
test('istilah Inggris di dalam kalimat Indonesia diterima', () =>
  expect(() =>
    checkAgainstSource(EN_20, EN_20.map((_, i) => `Dia memakai Sword of the North dan Blessing of the Moon untuk ke-${i} kalinya.`)),
  ).not.toThrow());
test('hasil yang terlalu ringkas ditolak', () =>
  expect(() => checkAgainstSource(EN_20, EN_20.map(() => 'Dia ke gerbang.'))).toThrow(AiOutputError));
test('terjemahan wajar diterima', () => expect(() => checkAgainstSource(EN_20, ID_20)).not.toThrow());
test('nama atau seruan pendek boleh sama', () =>
  expect(() => checkAgainstSource(['Gyges!', 'Ha ha ha!'], ['Gyges!', 'Ha ha ha!'])).not.toThrow());

test('bab dipecah pada batas paragraf dengan nomor berlanjut', () => {
  const paragraph = 'kata '.repeat(1000).trim();
  const parts = chunk(Array(9).fill(paragraph));
  expect(parts.map((p) => [p.from, p.items.length])).toEqual([
    [1, 4],
    [5, 4],
    [9, 1],
  ]);
  expect(chunk(['pendek'])).toEqual([{ from: 1, items: ['pendek'] }]);
  expect(chunk(['kata '.repeat(5000), 'b'])).toHaveLength(2);
});
