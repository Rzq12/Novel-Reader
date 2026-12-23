import { describe, expect, test } from 'vitest';
import { ChapterUnavailableError, ParseError, parseChapter, parseChapterList, parseNovel } from '@/lib/sources/hangulplanet/parse';
import { isAllowedUrl, normalizeNovelUrl } from '@/lib/sources/hangulplanet/url';
import * as f from '../helpers/fixtures';

const NOVEL = 'https://hangulplanet.com/novel/abc';

test.each([
  [`${NOVEL}/chapter-1`, NOVEL],
  [`${NOVEL}?order=asc#chapters`, NOVEL],
  [`  ${NOVEL}/ `, NOVEL],
  ['hangulplanet.com/novel/abc', NOVEL],
  ['https://hangulplanet.com.jahat.id/novel/abc', null],
  ['https://hangulplanet.com@jahat.id/novel/abc', null],
  ['https://hangulplanet.com:8443/novel/abc', null],
  ['http://hangulplanet.com/novel/abc', null],
  ['https://hangulplanet.com/admin', null],
  ['https://hangulplanet.com/novel/abc/../../admin', null],
  ['https://sakuraze.vercel.app/novel/abc', null],
  ['bukan tautan', null],
])('normalizeNovelUrl %s', (input, output) => expect(normalizeNovelUrl(input)).toBe(output));

test.each([
  [`${NOVEL}/chapter-1`, true],
  [`${NOVEL}?cpage=2`, true],
  ['https://hangulplanet.com/robots.txt', true],
  ['https://hangulplanet.com/api/novel/abc', false],
  ['http://hangulplanet.com/novel/abc', false],
  ['http://127.0.0.1/novel/abc', false],
  ['file:///novel/abc', false],
])('isAllowedUrl %s', (url, ok) => expect(isAllowedUrl(url)).toBe(ok));

describe('daftar bab', () => {
  test('data novel dan jumlah halaman', () =>
    expect(parseNovel(f.LIST_HTML)).toEqual({
      title: 'Novel Contoh',
      titleAlt: null,
      titleOriginal: null,
      synopsis: 'Sinopsis contoh.',
      authors: [],
      artists: [],
      genres: [],
      tags: [],
      status: null,
      listPages: 3,
    }));

  test('metadata lengkap diambil apa adanya, tanpa menebak yang tidak tertulis', () => {
    const full = {
      alternateName: ['예시 소설', 'Example Tale', 'Novel Contoh'],
      translationOfWork: { '@type': 'Book', name: '예시 소설' },
      author: { '@type': 'Person', name: ' Penulis  Contoh ' },
      genre: ['Action', 'Fantasy', 'Action'],
      creativeWorkStatus: 'Ongoing',
      datePublished: '2026-01-02',
      publisher: { name: 'HangulPlanet' },
    };
    const html = f.LIST_HTML.replace('"name":"Novel Contoh",', `"name":"Novel Contoh",${JSON.stringify(full).slice(1, -1)},`);
    expect(parseNovel(html)).toMatchObject({
      titleAlt: 'Example Tale',
      titleOriginal: '예시 소설',
      authors: ['Penulis Contoh'],
      artists: [],
      genres: ['Action', 'Fantasy'],
      status: 'berjalan',
    });
    expect(parseNovel(html.replace('"Ongoing"', '"Entah"')).status).toBeNull();
  });

  test('hanya dari #chapters, urut naik, tanpa duplikat', () =>
    expect(parseChapterList(f.LIST_HTML)).toEqual({
      skipped: 0,
      chapters: [1, 2, 4].map((n) => ({
        number: n,
        title: `Judul ${n}`,
        url: `https://hangulplanet.com/novel/contoh/chapter-${n}`,
      })),
    }));

  test('alamat bab yang tak dikenal dihitung', () => expect(parseChapterList(f.LIST_ODD).skipped).toBe(1));

  test('potongan yang datang belakangan disusun kembali', () =>
    expect(parseChapterList(f.LIST_STREAMED).chapters.map((c) => [c.number, c.title])).toEqual([
      [2, 'Judul 2'],
      [3, 'Judul 3'],
    ]));

  test('potongan yang tidak pernah datang dianggap galat', () =>
    expect(() => parseChapterList(f.LIST_HOLE)).toThrow(ParseError));

  test('halaman tanpa daftar bab dianggap galat', () =>
    expect(() => parseChapterList('<html><body>Halo</body></html>')).toThrow(ParseError));
});

describe('isi bab', () => {
  test('semua elemen teks ikut terbaca', () =>
    expect(parseChapter(f.CHAPTER_MIXED)).toEqual({
      title: 'Judul Contoh (1)',
      paragraphs: [
        '**Kata pembuka**',
        'Kalimat *miring* dan \\*bintang\\*.',
        'Butir satu',
        'Butir dua',
        '\\* \\* \\*',
        'Kutipan',
        '[Gambar]',
        'Penutup',
      ],
    }));

  test('teks lepas, ganti baris, dan tabel tidak hilang', () =>
    expect(parseChapter(f.CHAPTER_LOOSE_TEXT).paragraphs).toEqual(['Teks lepas', 'Baris satu', 'Baris **dua**', 'Sel']));

  test('potongan yang datang belakangan disusun kembali', () =>
    expect(parseChapter(f.CHAPTER_STREAMED).paragraphs).toEqual(['Awal', 'Tengah', 'Akhir']));

  test('potongan yang tidak pernah datang dianggap galat', () =>
    expect(() => parseChapter(f.CHAPTER_HOLE)).toThrow(ParseError));

  test('kata bersensor dan garis pemisah boleh ada di bab yang sama', () =>
    expect(parseChapter(f.chapterPage(['* * *', 'f***', '[Gambar]', 'a<hr>b'])).paragraphs).toEqual([
      '\\* \\* \\*',
      'f\\*\\*\\*',
      '[Gambar]',
      'a',
      '\\* \\* \\*',
      'b',
    ]));

  test('bab terkunci', () => expect(() => parseChapter(f.CHAPTER_LOCKED)).toThrow(ChapterUnavailableError));
  test('halaman yang bukan bab', () => expect(() => parseChapter('<h1>Halo</h1>')).toThrow(ParseError));
  test('komentar pembaca tidak ikut', () =>
    expect(parseChapter(f.CHAPTER_WITH_COMMENTS).paragraphs).toEqual(['Isi bab.']));

  test('HTML bersarang sangat dalam tidak membuat proses mati', () => {
    const deep = f.chapterPage([`${'<span>'.repeat(20_000)}dalam${'</span>'.repeat(20_000)}`]);
    expect(() => parseChapter(deep)).toThrow(ParseError);
  });
});
