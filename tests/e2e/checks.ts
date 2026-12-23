import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { PASSWORD, USERNAME } from './constants';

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

/**
 * Tidak ada gulir ke samping, dan semua kontrol mudah dikenai: 44px untuk jari. Untuk mouse berlaku WCAG 2.5.8,
 * yaitu 24px, atau lebih kecil asal lingkaran 24px di tengahnya tidak menyentuh kontrol lain.
 */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const touch = matchMedia('(pointer: coarse)').matches;
    const least = touch ? 44 : 24;
    if (document.documentElement.scrollWidth > window.innerWidth) found.push(`melebar sampai ${document.documentElement.scrollWidth}px`);
    const ids = [...document.querySelectorAll('body [id]')].map((el) => el.id);
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) found.push(`id ganda: ${id}`);
    const targets = new Map<Element, { name: string; box: DOMRect; small: boolean }>();
    for (const el of document.querySelectorAll<HTMLElement>('a[href], button, input:not([type=hidden]):not([type=file]), select, textarea, summary')) {
      const target = el.closest('label') ?? el;
      const box = target.getBoundingClientRect();
      if (box.width === 0 || target.closest('dialog:not([open])')) continue;
      const name = el.getAttribute('aria-label') || el.textContent || el.id || el.getAttribute('name') || el.tagName;
      // Tautan di dalam judul atau kalimat mengikuti tinggi teksnya, sesuai pengecualian WCAG 2.5.8. Tautan lewati baru terlihat saat difokus.
      const inText = el.closest('h1, h2, h3') !== null || el.matches('.sr-only') || getComputedStyle(el).display === 'inline';
      targets.set(target, { name, box, small: !inText && box.height < least });
      if (getComputedStyle(el).cursor !== 'pointer' && /^(A|BUTTON|SUMMARY|SELECT)$/.test(el.tagName) && !el.matches(':disabled'))
        found.push(`${el.textContent} tanpa kursor pointer`);
    }
    const middle = (box: DOMRect) => [box.x + box.width / 2, box.y + box.height / 2] as const;
    const crowded = (self: Element, box: DOMRect) => {
      const [x, y] = middle(box);
      return [...targets].some(([other, { box: near, small }]) => {
        if (other === self || other.contains(self) || self.contains(other)) return false;
        const [nx, ny] = middle(near);
        const gap = Math.hypot(Math.max(near.x - x, 0, x - near.right), Math.max(near.y - y, 0, y - near.bottom));
        return gap < 12 || (small && Math.hypot(nx - x, ny - y) < 24);
      });
    };
    for (const [target, { name, box, small }] of targets)
      if (small && (touch || crowded(target, box))) found.push(`${name} tingginya ${box.height}px`);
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

/** Browser baru dengan ukuran layar proyek ini, seperti perangkat lain yang belum masuk. */
export function fresh(browser: Browser, extra: Parameters<Browser['newContext']>[0] = {}): Promise<BrowserContext> {
  const { baseURL, viewport, hasTouch, isMobile, deviceScaleFactor, userAgent } = test.info().project.use;
  return browser.newContext({ baseURL, viewport, hasTouch, isMobile, deviceScaleFactor, userAgent, locale: 'id-ID', timezoneId: 'Asia/Jakarta', ...extra });
}

/** Masuk lewat formulir, lalu menunggu sapaan di Pustaka. */
export async function login(page: Page, username = USERNAME, password = PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Nama pengguna atau email').fill(username);
  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Selamat / })).toBeVisible();
}
