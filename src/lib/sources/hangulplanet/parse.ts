import type { WorkStatus } from '../../db/schema';
import { escapeInline, plainText } from '../../text/inline';
import {
  attr,
  elements,
  find,
  hasClass,
  isElement,
  isHiddenElement,
  isText,
  parseHtml,
  textOf,
  type Element,
  type Node,
} from '../html';
import { ORIGIN } from './url';

/** Susunan halaman tidak seperti yang dikenal. */
export class ParseError extends Error {}
/** Bab ada, tetapi isinya tidak dibuka untuk umum. */
export class ChapterUnavailableError extends Error {}

export interface ListedChapter {
  number: number;
  title: string;
  url: string;
}

const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();
const IMAGE = '[Gambar]';
const DIVIDER = escapeInline('* * *');

export interface NovelInfo {
  title: string;
  titleAlt: string | null;
  titleOriginal: string | null;
  synopsis: string;
  authors: string[];
  artists: string[];
  genres: string[];
  tags: string[];
  status: WorkStatus | null;
  listPages: number;
}

const STATUSES: Record<string, WorkStatus> = {
  ongoing: 'berjalan',
  completed: 'tamat',
  hiatus: 'hiatus',
  'on hiatus': 'hiatus',
  dropped: 'dihentikan',
  cancelled: 'dihentikan',
};

/** Metadata dari JSON-LD halaman novel. Yang tidak dicantumkan situsnya dibiarkan kosong. */
export function parseNovel(html: string): NovelInfo {
  const root = parseHtml(html);
  const book = [...elements(root)]
    .filter((el) => el.tagName === 'script' && attr(el, 'type') === 'application/ld+json')
    .map(readJson)
    .find((data) => data?.['@type'] === 'Book');
  const h1 = find(root, (el) => el.tagName === 'h1');
  const title = squash(String(book?.name ?? (h1 ? textOf(h1) : '')));
  if (!title) throw new ParseError('Judul novel tidak ditemukan.');

  const [titleOriginal = null] = names((book?.translationOfWork as Record<string, unknown> | undefined)?.name);
  const titleAlt = names(book?.alternateName).filter((name) => name !== titleOriginal && name !== title);
  let listPages = 1;
  for (const el of elements(root)) {
    const page = attr(el, 'href')?.match(/[?&]cpage=(\d+)/)?.[1];
    if (page) listPages = Math.max(listPages, Number(page));
  }
  return {
    title,
    titleAlt: titleAlt.join(', ') || null,
    titleOriginal,
    synopsis: squash(String(book?.description ?? '')),
    authors: names(book?.author),
    artists: names(book?.illustrator),
    genres: names(book?.genre),
    tags: names(book?.keywords),
    status: STATUSES[squash(String(book?.creativeWorkStatus ?? '')).toLowerCase()] ?? null,
    listPages,
  };
}

/** Nama dari nilai JSON-LD yang bisa berupa teks, objek dengan `name`, atau daftar keduanya. */
function names(value: unknown): string[] {
  const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  const out = list
    .flatMap((item) => (typeof item === 'string' ? item.split(',') : [String((item as { name?: unknown }).name ?? '')]))
    .map((name) => squash(name).slice(0, 200))
    .filter(Boolean);
  return [...new Set(out)].slice(0, 30);
}

export function parseChapterList(html: string): { chapters: ListedChapter[]; skipped: number } {
  const section = find(parseHtml(html), (el) => attr(el, 'id') === 'chapters');
  if (!section) throw new ParseError('Daftar bab tidak ditemukan.');
  requireComplete(section);

  const byNumber = new Map<number, ListedChapter>();
  let skipped = 0;
  for (const link of elements(section)) {
    const path = link.tagName === 'a' ? URL.parse(attr(link, 'href') ?? '', ORIGIN)?.pathname : undefined;
    if (!path || !/^\/novel\/[^/]+\/[^/]+/.test(path)) continue;
    const number = Number(path.match(/^\/novel\/[^/]+\/chapter-(\d+)\/?$/)?.[1] ?? NaN);
    if (!Number.isSafeInteger(number)) {
      skipped++;
      continue;
    }
    const spans = link.childNodes.filter((n): n is Element => isElement(n) && n.tagName === 'span');
    const title = spans[1] ? squash(textOf(spans[1])) : '';
    if (!byNumber.has(number)) byNumber.set(number, { number, title: title || `Bab ${number}`, url: ORIGIN + path });
  }
  return { chapters: [...byNumber.values()].sort((a, b) => a.number - b.number), skipped };
}

export function parseChapter(html: string): { title: string; paragraphs: string[] } {
  const root = parseHtml(html);
  const article = find(root, (el) => attr(el, 'data-reader-article') !== undefined);
  if (!article) throw new ParseError('Isi bab tidak ditemukan di halaman ini.');
  const h1 = find(article, (el) => el.tagName === 'h1');
  const prose = find(article, (el) => hasClass(el, 'reader-prose'));
  if (!prose) throw new ChapterUnavailableError('Bab ini terkunci atau belum dibuka untuk umum.');
  requireComplete(prose);

  const { paragraphs, read } = readParagraphs(prose);
  if (paragraphs.length === 0) throw new ChapterUnavailableError('Bab ini kosong di situs sumbernya.');
  requireSameText(prose, read);
  return { title: squash(h1 ? textOf(h1) : '').replace(/^chapter\s+\d+\s*[:.-]\s*/i, ''), paragraphs };
}

function readJson(el: Element): Record<string, unknown> | null {
  try {
    const node = el.childNodes[0];
    return node && isText(node) ? JSON.parse(node.value) : null;
  } catch {
    return null;
  }
}

function requireComplete(region: Element): void {
  if (find(region, (el) => el.tagName === 'template'))
    throw new ParseError('Halaman tidak terkirim lengkap dari situs sumber.');
}

const INLINE = new Set('a abbr b bdi bdo cite code del dfn em font i ins kbd mark q ruby rt rp s samp small span strike strong sub sup time u var wbr'.split(' '));
const MAX_DEPTH = 200;

interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
}

/** Mengubah isi bab menjadi paragraf. Elemen yang tidak dikenal dianggap blok, jadi teksnya tetap terbaca. */
function readParagraphs(prose: Element): { paragraphs: string[]; read: string } {
  const out: string[] = [];
  let read = '';
  let runs: Run[] = [];
  const flush = () => {
    const text = serialize(runs);
    if (text) out.push(text);
    read += plainText(text);
    runs = [];
  };
  const visit = (node: Node, bold: boolean, italic: boolean, depth: number): void => {
    if (depth > MAX_DEPTH) throw new ParseError('Susunan halaman bab terlalu rumit untuk dibaca.');
    if (isText(node)) {
      runs.push({ text: node.value.replace(/\s+/g, ' '), bold, italic });
      return;
    }
    if (!isElement(node) || isHiddenElement(node)) return;
    const tag = node.tagName;
    if (tag === 'br') return flush();
    if (tag === 'hr' || tag === 'img') {
      flush();
      out.push(tag === 'hr' ? DIVIDER : IMAGE);
      return;
    }
    const inline = INLINE.has(tag);
    if (!inline) flush();
    for (const child of node.childNodes)
      visit(child, bold || tag === 'strong' || tag === 'b', italic || tag === 'em' || tag === 'i', depth + 1);
    if (!inline) flush();
  };
  visit(prose, false, false, 0);
  return { paragraphs: out, read };
}

function serialize(runs: Run[]): string {
  const merged: Run[] = [];
  for (const run of runs) {
    const last = merged.at(-1);
    const sameStyle = last && last.bold === run.bold && last.italic === run.italic;
    if (last && (sameStyle || !run.text.trim())) last.text += run.text;
    else merged.push({ ...run });
  }
  return squash(
    merged
      .map(({ text, bold, italic }) => {
        const [, before = '', core = '', after = ''] = text.match(/^(\s*)(.*?)(\s*)$/s) ?? [];
        const marker = core ? (bold ? '**' : '') + (italic ? '*' : '') : '';
        return `${before}${marker}${escapeInline(core)}${[...marker].reverse().join('')}${after}`;
      })
      .join(''),
  );
}

/** Pengaman: seluruh teks di halaman harus ada di paragraf. */
function requireSameText(prose: Element, read: string): void {
  const bare = (text: string) => text.replace(/\s+/g, '');
  if (bare(read) !== bare(textOf(prose))) throw new ParseError('Sebagian teks bab tidak terbaca.');
}
