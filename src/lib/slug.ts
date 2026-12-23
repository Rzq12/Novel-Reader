/** Bentuk seragam untuk membandingkan nama: huruf kecil, tanpa aksen, dipisah tanda hubung. */
export const slugify = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

/** Memecah isian "a, b, c" menjadi daftar tanpa yang kosong dan ganda. */
export function splitNames(text: string, max = 30): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(',')) {
    const name = part.replace(/\s+/g, ' ').trim().slice(0, 80);
    const key = slugify(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out.slice(0, max);
}
