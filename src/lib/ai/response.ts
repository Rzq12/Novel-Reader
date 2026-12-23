import type { TermKind } from '../db/schema';
import { plainText } from '../text/inline';
import { AiOutputError } from './client';

export interface TermDraft {
  source: string;
  target: string;
  kind: TermKind;
  note: string;
}

export const TERMS_MARKER = '===ISTILAH===';
const KINDS: readonly string[] = ['tokoh', 'tempat', 'jurus', 'lainnya'] satisfies TermKind[];

/** Membaca jawaban bernomor. Semua nomor yang diminta harus ada tepat sekali dan berisi. */
export function parseResponse(raw: string, expected: number[]): { byNumber: Map<number, string>; terms: TermDraft[] } {
  const answer = raw.replace(/^\s*<think>.*?<\/think>/s, '');
  const [body = '', ...rest] = answer.split(/^\s*=+\s*ISTILAH\s*=+\s*$/im);
  const wanted = new Set(expected);
  const byNumber = new Map<number, string>();
  let current: number | null = null;

  for (const line of body.split(/\r?\n/)) {
    const [, digits, text] = line.match(/^\s*\[(\d+)\]\s?(.*)$/) ?? [];
    if (digits !== undefined) {
      current = Number(digits);
      if (!wanted.has(current)) throw new AiOutputError(`AI menambah paragraf yang tidak diminta (nomor ${current}).`);
      if (byNumber.has(current)) throw new AiOutputError(`AI mengulang paragraf nomor ${current}.`);
      byNumber.set(current, text!);
    } else if (current !== null) byNumber.set(current, `${byNumber.get(current)}\n${line}`);
  }
  for (const [n, text] of byNumber) byNumber.set(n, text.replace(/\n\s*\n+/g, '\n').trim());

  const missing = expected.filter((n) => !byNumber.get(n));
  if (missing.length > 0) throw new AiOutputError(`AI tidak menerjemahkan ${missing.length} dari ${expected.length} paragraf.`);
  return { byNumber, terms: parseTerms(rest.join('\n')) };
}

function parseTerms(text: string): TermDraft[] {
  const terms: TermDraft[] = [];
  for (const line of text.split(/\r?\n/)) {
    const [source = '', target = '', kind = '', note = ''] = line.split('|').map((part) => part.trim());
    if (!source || !target || source.length > 80 || target.length > 80 || !KINDS.includes(kind.toLowerCase())) continue;
    terms.push({ source, target, kind: kind.toLowerCase() as TermKind, note: note.slice(0, 200) });
  }
  return terms;
}

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const normal = (text: string): string => plainText(text).replace(/\s+/g, ' ').trim().toLowerCase();

/** Menolak hasil yang belum diterjemahkan atau diringkas, walaupun nomornya lengkap. */
export function checkAgainstSource(src: string[], out: string[]): void {
  const long = src.map((text, i) => [normal(text), normal(out[i] ?? '')] as const).filter(([text]) => words(text) >= 6);
  const same = long.filter(([a, b]) => a === b).length;
  if (long.length > 0 && same / long.length > 0.3) throw new AiOutputError('AI mengembalikan teks yang belum diterjemahkan.');

  const size = (list: string[]) => list.reduce((sum, text) => sum + normal(text).length, 0);
  if (size(src) >= 200 && size(out) < size(src) * 0.6) throw new AiOutputError('Hasil AI terlalu ringkas dibanding aslinya.');
}

/** Memecah bab panjang pada batas paragraf. `from` adalah nomor paragraf pertama, mulai dari 1. */
export function chunk(paragraphs: string[], maxWords = 4000): { from: number; items: string[] }[] {
  const parts: { from: number; items: string[] }[] = [];
  let size = 0;
  paragraphs.forEach((text, i) => {
    const count = words(text);
    const last = parts.at(-1);
    if (last && size + count <= maxWords) {
      last.items.push(text);
      size += count;
    } else {
      parts.push({ from: i + 1, items: [text] });
      size = count;
    }
  });
  return parts;
}
