export const HOST = 'hangulplanet.com';
export const ORIGIN = `https://${HOST}`;

function parseSourceUrl(input: string): URL | null {
  const url = URL.parse(input);
  const ok = url && url.protocol === 'https:' && url.host === HOST && !url.username && !url.password;
  return ok ? url : null;
}

/** Alamat novel yang seragam dari tautan novel atau bab. null kalau bukan HangulPlanet. */
export function normalizeNovelUrl(input: string): string | null {
  const text = input.trim();
  const url = parseSourceUrl(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  const slug = url?.pathname.match(/^\/novel\/([a-z0-9-]+)(?:\/chapter-\d+)?\/?$/i)?.[1];
  return slug ? `${ORIGIN}/novel/${slug}` : null;
}

/** Satu-satunya alamat yang boleh diambil server. */
export function isAllowedUrl(input: string): boolean {
  const url = parseSourceUrl(input);
  return url !== null && (url.pathname.startsWith('/novel/') || url.pathname === '/robots.txt');
}
