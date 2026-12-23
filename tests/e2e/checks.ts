import { expect, test, type Page } from '@playwright/test';

/** Galat di console atau halaman, dari semua browser yang dipakai tes ini. */
export const problems: string[] = [];

export function watch(target: Page): Page {
  target.on('console', (m) => m.type() === 'error' && problems.push(`${target.url()} ${m.text()}`));
  target.on('pageerror', (e) => problems.push(`${target.url()} ${e.message}`));
  target.on('request', (r) => {
    const { hostname, protocol } = new URL(r.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') problems.push(`permintaan keluar: ${r.url()}`);
  });
  return target;
}

/** Tidak ada gulir ke samping, dan semua kontrol cukup besar untuk jari. */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) found.push(`melebar sampai ${document.documentElement.scrollWidth}px`);
    for (const el of document.querySelectorAll<HTMLElement>('a[href], button, input:not([type=hidden]), select, textarea, summary')) {
      const target = el.closest('label') ?? el;
      const { width, height } = target.getBoundingClientRect();
      if (width === 0 || target.closest('dialog:not([open])')) continue;
      const inHeading = el.closest('h1, h2') !== null;
      if (!inHeading && height < 44) found.push(`${el.textContent || el.id} tingginya ${height}px`);
      if (getComputedStyle(el).cursor !== 'pointer' && /^(A|BUTTON|SUMMARY|SELECT)$/.test(el.tagName) && !el.matches(':disabled'))
        found.push(`${el.textContent} tanpa kursor pointer`);
    }
    return found;
  });
}
/** Memotret halaman di mode terang dan gelap, dan memeriksa tata letaknya. */
export async function inspectPage(page: Page, name: string): Promise<void> {
  const size = test.info().project.name;
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({ path: `test-results/layar/${size}-${name}-${colorScheme}.png` });
    expect.soft(await layoutProblems(page), `${name} ${colorScheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}
