import { escapeInline } from './text/inline';

export const MAX_CHAPTER_CHARS = 2_000_000;

/**
 * Mengubah naskah teks biasa menjadi paragraf. Paragraf dipisah baris kosong. Kalau tidak ada baris
 * kosong sama sekali, tiap baris dianggap satu paragraf.
 */
export function toParagraphs(text: string): string[] {
  const clean = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    // Karakter kendali tidak terlihat dan tidak punya arti di naskah.
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B\u2060\uFEFF]/g, '')
    .trim();
  const blocks = /\n[ \t]*\n/.test(clean) ? clean.split(/\n[ \t]*\n+/) : clean.split('\n');
  return blocks.map((block) => escapeInline(block.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim())).filter(Boolean);
}

/** Kebalikan dari `toParagraphs`, untuk mengisi kotak suntingan. */
export const fromParagraphs = (paragraphs: string[]): string =>
  paragraphs.map((p) => p.replace(/\\([\\*])/g, '$1')).join('\n\n');

/** Nomor dan judul bab dari nama berkas, misalnya "012 - Gerbang.txt". */
export function readFileName(name: string): { number: number | null; title: string } {
  const base = name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  const [, digits, rest] = base.match(/^\D{0,12}?(\d{1,6})(?!\d)[\s._:-]*(.*)$/) ?? [];
  return { number: digits ? Number(digits) : null, title: (digits ? rest! : base).replace(/_/g, ' ').trim() };
}
