import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { API_KEY, PASSWORD } from './constants';
import { inspectPage, problems, watch } from './checks';

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let keyboard: boolean;
/** Laptop memakai papan tombol saja, ponsel memakai sentuhan. Alurnya sama. */
async function use(control: Locator, on: Page = page): Promise<void> {
  await expect(control).toBeVisible();
  if (!keyboard) return control.tap();
  for (let i = 0; i < 400; i++) {
    if (await control.evaluate((el) => el === document.activeElement)) return on.keyboard.press('Enter');
    await on.keyboard.press('Tab');
  }
  throw new Error(`Tidak terjangkau dengan Tab: ${control}`);
}
async function type(control: Locator, text: string, on: Page = page): Promise<void> {
  if (!keyboard) return control.fill(text);
  for (let i = 0; i < 400 && !(await control.evaluate((el) => el === document.activeElement)); i++) await on.keyboard.press('Tab');
  await on.keyboard.press('ControlOrMeta+A');
  await on.keyboard.type(text);
}
async function login(on: Page): Promise<void> {
  await on.goto('/');
  await expect(on).toHaveURL(/\/login$/);
  await type(on.getByLabel('Kata sandi'), PASSWORD, on);
  await use(on.getByRole('button', { name: 'Masuk' }), on);
  await expect(on.getByRole('heading', { name: 'Novel Saya' })).toBeVisible();
}
const link = (name: string | RegExp) => page.getByRole('link', { name, exact: typeof name === 'string' });
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const paragraph = (n: number, on: Page = page) => on.locator(`[data-p="${n}"]`);
const topOf = (n: number, on: Page = page) => paragraph(n, on).evaluate((el) => Math.round(el.getBoundingClientRect().top));

const inspect = (name: string) => inspectPage(page, name);

const fresh = async (browser: Browser) => {
  const { baseURL, viewport, hasTouch, isMobile, deviceScaleFactor, userAgent } = test.info().project.use;
  return browser.newContext({ baseURL, viewport, hasTouch, isMobile, deviceScaleFactor, userAgent, locale: 'id-ID' });
};

test.beforeAll(async ({ browser }) => {
  keyboard = test.info().project.name === 'laptop';
  context = await fresh(browser);
  page = watch(await context.newPage());
});
test.afterAll(() => context.close());

test('login: salah ditolak, benar masuk ke rak kosong', async () => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await inspect('login');
  await type(page.getByLabel('Kata sandi'), 'salah-sekali');
  await use(button('Masuk'));
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await login(page);
  await expect(page.getByText('Belum ada novel. Tempel tautan dari HangulPlanet untuk mulai.')).toBeVisible();
  await inspect('rak-kosong');
});

test('menambah novel: tautan salah dijelaskan, tautan benar mengambil daftar bab', async () => {
  await use(link('Tambah novel'));
  await type(page.getByLabel('Tautan novel di HangulPlanet'), 'https://contoh.id/novel/x');
  await use(button('Ambil novel'));
  await expect(page.getByText('Tautan ini bukan halaman novel HangulPlanet.')).toBeVisible();
  await expect(page.getByLabel('Tautan novel di HangulPlanet')).toHaveValue('https://contoh.id/novel/x');
  await inspect('tambah-salah');
  await type(page.getByLabel('Tautan novel di HangulPlanet'), 'https://hangulplanet.com/novel/contoh/chapter-1');
  await use(button('Ambil novel'));
  await expect(page.getByText('Mengambil daftar bab. Novel panjang bisa butuh beberapa menit.')).toBeVisible();
  await expect(page.getByRole('heading', { name: '120 bab' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Novel Contoh' })).toBeVisible();
  await inspect('novel');
});

test('halaman daftar bab dan perbarui', async () => {
  await use(link('101 sampai 120'));
  await expect(link(/Judul 120/)).toBeVisible();
  await use(link('1 sampai 100'));
  await expect(link(/Judul 100\b/)).toBeVisible();
  await use(button('Perbarui daftar bab'));
  await expect(page.getByText('Mengambil daftar bab.', { exact: false })).toBeVisible();
  await expect(page.getByText('Mengambil daftar bab.', { exact: false })).toBeHidden({ timeout: 15_000 });
});

test('membaca: Inggris dulu, terjemahan muncul setelah diminta, EN di paragraf yang sama', async () => {
  await use(link('Mulai bab 1'));
  await expect(page).toHaveURL(/\/bab\/1$/);
  await expect(paragraph(0)).toContainText('Chapter 1 paragraph 1.', { timeout: 15_000 });
  await inspect('baca-inggris');
  await expect(button('Terjemahan siap, tampilkan')).toBeVisible({ timeout: 15_000 });
  await expect(paragraph(0)).toContainText('Chapter 1 paragraph 1.');
  await inspect('terjemahan-siap');
  await use(button('Terjemahan siap, tampilkan'));
  await expect(paragraph(0)).toContainText('Terjemahan paragraf 1');
  await expect(page.getByRole('heading', { level: 1, name: /Judul Terjemahan/ })).toBeVisible();
  await inspect('baca-terjemahan');

  await paragraph(20).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 56));
  const before = await topOf(20);
  await use(button('EN: teks Inggris'));
  await expect(paragraph(20)).toContainText('Chapter 1 paragraph 21.');
  expect(Math.abs((await topOf(20)) - before)).toBeLessThanOrEqual(2);
  await expect(paragraph(20).locator('em').first()).toHaveText('old');
  await use(button('EN: teks Inggris'));
  await expect(paragraph(20)).toContainText('Terjemahan paragraf 21');
});

test('tampilan bacaan diatur, ditutup dengan Escape, dan bertahan setelah dimuat ulang', async () => {
  await use(button('Aa: tampilan bacaan'));
  const dialog = page.getByRole('dialog', { name: 'Tampilan bacaan' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Gelap').press('Space');
  await dialog.getByLabel(/Ukuran huruf/).press('ArrowRight');
  await dialog.getByLabel(/Jarak baris/).press('ArrowRight');
  await expect(dialog.getByText('Ukuran huruf: 20')).toBeVisible();
  await inspect('tampilan-bacaan');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button('Aa: tampilan bacaan')).toBeFocused();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(paragraph(0)).toHaveCSS('font-size', '20px');
  await use(button('Aa: tampilan bacaan'));
  await dialog.getByLabel('Ikuti perangkat').press('Space');
  await use(dialog.getByRole('button', { name: 'Tutup' }));
  await expect(dialog).toBeHidden();
});

test('bab berikutnya sudah siap, dan posisi berlanjut di perangkat lain', async ({ browser }) => {
  // Bab baru dibuka setelah posisi bab lama terkirim, jadi kiriman berikutnya pasti milik bab 2.
  const opened = page.waitForResponse((r) => r.url().endsWith('/open') && r.ok());
  await use(link('Bab 2'));
  await opened;
  await expect(page).toHaveURL(/\/bab\/2$/);
  // Bab 2 sudah disiapkan selagi bab 1 dibaca, jadi langsung berbahasa Indonesia.
  await expect(paragraph(0)).toContainText('Terjemahan paragraf 1');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/progress') && r.ok());
  if (keyboard) for (let i = 0; i < 3; i++) await page.keyboard.press('PageDown');
  else await page.mouse.wheel(0, 2500);
  const { paragraph: last } = (await saved).request().postDataJSON() as { paragraph: number };
  expect(last).toBeGreaterThan(3);

  const other = await fresh(browser);
  const second = watch(await other.newPage());
  await login(second);
  await use(second.getByRole('link', { name: 'Lanjut bab 2' }), second);
  await expect(paragraph(last, second)).toBeInViewport();
  expect(Math.abs((await topOf(last, second)) - 56)).toBeLessThanOrEqual(2);

  // Perangkat kedua maju ke bab 3. Tab lama yang dimuat ulang di bab 2 tidak boleh menggesernya.
  const openedOn = (target: Page) => target.waitForResponse((r) => r.url().endsWith('/open') && r.ok());
  const third = openedOn(second);
  await use(second.getByRole('link', { name: 'Bab 3' }), second);
  await third;
  const reloaded = openedOn(page);
  await page.reload();
  await reloaded;
  await other.close();

  await use(link('Novel Contoh'));
  await expect(page.getByRole('heading', { name: '120 bab' })).toBeVisible();
  await use(link('Novel Saya'));
  await expect(page.getByText('Bab 3 dari 120 bab')).toBeVisible();
  await inspect('rak');
});

test('pengaturan: isian salah dijelaskan, API key tidak pernah dikirim ke browser', async () => {
  await use(link('Pengaturan'));
  await expect(page.getByText('Server AI tersambung, 2 model tersedia.')).toBeVisible();
  expect(await page.content()).not.toContain(API_KEY);
  await type(page.getByLabel('Batas bab per hari'), '0');
  await use(button('Simpan pengaturan'));
  await expect(page.getByText('Perbaiki: Isi angka 1 sampai 1000.')).toBeVisible();
  await expect(page.getByText('Belum tersimpan. Periksa kolom yang diberi keterangan.')).toBeVisible();
  await expect(page.getByLabel('Batas bab per hari')).toHaveValue('0');
  await expect(page.getByLabel('Batas bab per hari')).toBeFocused();
  await inspect('pengaturan');
  await type(page.getByLabel('Batas bab per hari'), '50');
  await type(page.getByLabel('Model cadangan'), 'model-b');
  await use(button('Simpan pengaturan'));
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Batas bab per hari')).toHaveValue('50');
  await expect(page.getByText('dari 50 bab.', { exact: false })).toBeVisible();
});

test('membandingkan model dan memilih salah satunya', async () => {
  await use(link('Bandingkan hasil beberapa model'));
  await inspect('bandingkan');
  await type(page.getByLabel('Model 1'), 'model-rusak');
  await type(page.getByLabel('Model 2'), 'model-b');
  await use(button('Mulai bandingkan'));
  await expect(page.getByText('Gagal. Server AI menolak model "model-rusak" (404): ditolak Bearer ***')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/^Selesai/)).toBeVisible({ timeout: 15_000 });
  await inspect('hasil-perbandingan');
  await use(page.getByText('Tampilkan 15 paragraf lainnya'));
  await expect(page.getByText('Chapter 2 paragraph 40.', { exact: false }).or(page.getByText('Chapter 1 paragraph 40.', { exact: false }))).toBeVisible();
  await use(button('Pakai model ini: model-b'));
  await expect(page.getByText('Model utama saat ini')).toBeVisible();
  await use(link('Bandingkan lagi'));
  await expect(page.getByRole('heading', { name: 'Bandingkan model' })).toBeVisible();
});

test('alamat yang salah dijelaskan', async () => {
  const before = problems.length;
  const res = await page.goto('/novel/1/bab/999');
  expect(res!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
  await inspect('tidak-ditemukan');
  problems.length = before; // Browser selalu mencatat jawaban 404 sebagai galat.
  await use(link('Kembali ke rak buku'));
  await expect(page.getByRole('heading', { name: 'Novel Saya' })).toBeVisible();
});

test('login berhasil walau JavaScript belum siap', async ({ browser }) => {
  const { baseURL } = test.info().project.use;
  const plain = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const early = await plain.newPage();
  await early.goto('/login');
  await early.getByLabel('Kata sandi').fill(PASSWORD);
  await early.getByRole('button', { name: 'Masuk' }).click();
  await expect(early.getByRole('heading', { name: 'Novel Saya' })).toBeVisible();
  await plain.close();
});

test('tanpa login, isi tidak bocor', async ({ browser }) => {
  const stranger = await fresh(browser);
  for (const path of ['/', '/novel/1', '/novel/1/bab/1', '/pengaturan']) {
    const res = await stranger.request.get(path);
    expect(res.url()).toMatch(/\/login$/);
    expect(await res.text()).not.toMatch(/Novel Contoh|Terjemahan paragraf|Chapter 1 paragraph/);
  }
  const origin = test.info().project.use.baseURL!;
  // Cookie karangan melewati proxy, tetapi tidak melewati pemeriksaan sesi.
  const visitors: Record<string, string>[] = [{}, { cookie: '__Host-sesi=karangan' }];
  for (const headers of visitors) {
    expect((await stranger.request.get('/api/chapters/1/state', { headers })).status()).toBe(401);
    expect((await stranger.request.post('/api/chapters/1/open', { headers: { ...headers, origin } })).status()).toBe(401);
  }
  const page1 = await stranger.request.get('/novel/1/bab/1', { headers: { cookie: '__Host-sesi=karangan' } });
  expect(await page1.text()).not.toMatch(/Novel Contoh|Terjemahan paragraf|Chapter 1 paragraph/);
  await stranger.close();
});

test('tidak ada galat di console dan tidak ada permintaan ke situs lain', () => expect(problems).toEqual([]));
