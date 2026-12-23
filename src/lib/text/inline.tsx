import type { ReactNode } from 'react';

/** Teks disimpan dengan `**tebal**` dan `*miring*`. Bintang dan garis miring asli diberi `\` di depannya. */
export const escapeInline = (text: string): string => text.replace(/[\\*]/g, '\\$&');

export const plainText = (text: string): string => flatten(tokens(text));

export const renderInline = (text: string): ReactNode[] => toReact(tokens(text));

type Token = string | { tag: 'strong' | 'em'; children: Token[] };

function tokens(text: string): Token[] {
  const out: Token[] = [];
  let plain = '';
  let i = 0;
  while (i < text.length) {
    const next = text[i + 1];
    if (text[i] === '\\' && (next === '*' || next === '\\')) {
      plain += next;
      i += 2;
      continue;
    }
    const marker = text.startsWith('**', i) ? '**' : text[i] === '*' ? '*' : null;
    const end = marker ? closing(text, i + marker.length, marker) : -1;
    if (marker && end > 0) {
      if (plain) out.push(plain);
      plain = '';
      out.push({ tag: marker === '**' ? 'strong' : 'em', children: tokens(text.slice(i + marker.length, end)) });
      i = end + marker.length;
    } else {
      plain += marker ?? text[i];
      i += marker?.length ?? 1;
    }
  }
  if (plain) out.push(plain);
  return out;
}

/** Posisi penanda penutup, atau -1. Penanda tidak boleh menempel pada spasi di sisi dalam. */
function closing(text: string, from: number, marker: '*' | '**'): number {
  if (/\s|^$/.test(text[from] ?? '')) return -1;
  // `***x***`: isi `**` dibuka dengan `*`, jadi penutup `*` milik isinya harus dilewati.
  const inner = marker === '**' && text[from] === '*' ? 1 : 0;
  for (let i = from + inner; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '*') {
      let run = 1;
      while (text[i + run] === '*') run++;
      const fits = marker === '**' ? run >= 2 + inner : run !== 2;
      if (fits && i > from && !/\s/.test(text[i - 1]!)) return i + inner;
      i += run - 1;
    }
  }
  return -1;
}

const flatten = (list: Token[]): string => list.map((t) => (typeof t === 'string' ? t : flatten(t.children))).join('');

const toReact = (list: Token[]): ReactNode[] =>
  list.map((t, i) => {
    if (typeof t === 'string') return t;
    const Tag = t.tag;
    return <Tag key={i}>{toReact(t.children)}</Tag>;
  });
