import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5';

export type Node = Tree.Node;
export type Element = Tree.Element;

export const isElement = (node: Node): node is Element => 'tagName' in node;
export const isText = (node: Node): node is Tree.TextNode => node.nodeName === '#text';
const isComment = (node: Node): node is Tree.CommentNode => node.nodeName === '#comment';
const childrenOf = (node: Node): Tree.ChildNode[] => ('childNodes' in node ? node.childNodes : []);

export const attr = (el: Element, name: string): string | undefined => el.attrs.find((a) => a.name === name)?.value;
export const hasClass = (el: Element, name: string): boolean => (attr(el, 'class') ?? '').split(/\s+/).includes(name);

/** Semua simpul dalam urutan dokumen. Tidak rekursif, jadi aman untuk HTML yang bersarang dalam. */
export function* walk(root: Node): Generator<Node> {
  const stack: Node[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    yield node;
    const children = childrenOf(node);
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]!);
  }
}

export function* elements(root: Node): Generator<Element> {
  for (const node of walk(root)) if (isElement(node)) yield node;
}

export function find(root: Node, match: (el: Element) => boolean): Element | undefined {
  for (const el of elements(root)) if (match(el)) return el;
  return undefined;
}

export function textOf(root: Node): string {
  let out = '';
  for (const node of walk(root)) if (isText(node) && !isHiddenText(node)) out += node.value;
  return out;
}

const HIDDEN = new Set(['script', 'style', 'noscript', 'svg', 'template']);
export const isHiddenElement = (el: Element): boolean => HIDDEN.has(el.tagName);
const isHiddenText = (node: Tree.TextNode): boolean =>
  node.parentNode !== null && isElement(node.parentNode) && isHiddenElement(node.parentNode);

/**
 * Membaca HTML dan menyusun potongan yang dikirim bertahap oleh React.
 * React menaruh isi di `<div hidden id="S:1">`, lalu `$RS("S:1","P:1")` atau `$RC("B:0","S:0")`
 * memindahkannya ke `<template>` yang sesuai. Tanpa langkah ini sebagian isi berada di tempat yang salah.
 */
export function parseHtml(html: string): Node {
  const root = parse(html);
  const byId = new Map<string, Element>();
  const moves: [slot: string, segment: string, boundary: boolean][] = [];
  for (const el of elements(root)) {
    const id = attr(el, 'id');
    if (id && !byId.has(id)) byId.set(id, el);
    if (el.tagName !== 'script') continue;
    const code = childrenOf(el).map((c) => (isText(c) ? c.value : '')).join('');
    for (const [, kind, a, b] of code.matchAll(/\$R([SC])\("([A-Z]:[\w-]+)","([A-Z]:[\w-]+)"/g))
      moves.push(kind === 'S' ? [b!, a!, false] : [a!, b!, true]);
  }
  for (const [slotId, segmentId, boundary] of moves) {
    const slot = byId.get(slotId);
    const segment = byId.get(segmentId);
    if (slot && segment) fill(slot, segment, boundary);
  }
  return root;
}

function fill(slot: Element, segment: Element, boundary: boolean): void {
  const parent = slot.parentNode;
  if (!parent) return;
  const siblings = parent.childNodes;
  const start = siblings.indexOf(slot);
  let end = start + 1;
  // Batas Suspense: buang tampilan "sedang memuat" sampai komentar penutupnya.
  if (boundary) {
    for (let depth = 0; end < siblings.length; end++) {
      const node = siblings[end]!;
      if (!isComment(node)) continue;
      if (/^\$[?!~]?$/.test(node.data)) depth++;
      else if (node.data === '/$' && depth-- === 0) break;
    }
  }
  const moved = segment.childNodes;
  segment.childNodes = [];
  if (segment.parentNode) {
    const others = segment.parentNode.childNodes;
    others.splice(others.indexOf(segment), 1);
  }
  for (const node of moved) node.parentNode = parent;
  const at = siblings.indexOf(slot);
  siblings.splice(at, end - start, ...moved);
}
