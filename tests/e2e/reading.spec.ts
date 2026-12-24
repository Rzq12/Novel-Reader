import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { API_KEY, PASSWORD, USERNAME } from './constants';
import { fresh, inspectPage, login, problems, watch } from './checks';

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
const link = (name: string | RegExp) => page.getByRole('link', { name, exact: typeof name === 'string' });
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const heading = (name: string | RegExp) => page.getByRole('heading', { name, exact: typeof name === 'string' });
const paragraph = (n: number, on: Page = page) => on.locator(`[data-p="${n}"]`);
const topOf = (n: number, on: Page = page) => paragraph(n, on).evaluate((el) => Math.round(el.getBoundingClientRect().top));
/** Batas bawah bilah atas, tempat paragraf yang sedang dibaca diletakkan. */
const readingEdge = (on: Page = page) => on.locator('[data-bar]').evaluate((el) => (el as HTMLElement).offsetHeight + 8);

const inspect = (name: string) => inspectPage(page, name);

test.beforeAll(async ({ browser }) => {
  keyboard = test.info().project.name === 'laptop';
  context = await fresh(browser);
  page = watch(await context.newPage());
});
test.afterAll(() => context.close());

test('login: salah ditolak, benar masuk ke pustaka kosong', async () => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await inspect('login');
  await type(page.getByLabel('Nama pengguna atau email'), USERNAME);
  await type(page.getByLabel('Kata sandi'), 'salah-sekali');
  await use(button('Masuk'));
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await type(page.getByLabel('Nama pengguna atau email'), USERNAME);
  await type(page.getByLabel('Kata sandi'), PASSWORD);
  await use(button('Masuk'));
  await expect(heading(/^Selamat /)).toBeVisible();
  await expect(heading('Pustaka masih kosong')).toBeVisible();
  await inspect('pustaka-kosong');
});

test('impor: tautan salah dijelaskan, tautan benar menunggu tinjauan sebelum terbit', async () => {
  await use(link('Impor karya'));
  const links = page.getByLabel('Tautan novel di HangulPlanet');
  await type(links, 'https://contoh.id/novel/x');
  await use(button('Masukkan ke antrean'));
  await expect(page.getByText('Tautan ini bukan halaman novel HangulPlanet.')).toBeVisible();
  await expect(links).toHaveValue('https://contoh.id/novel/x');
  await inspect('impor-salah');
  await type(links, 'https://hangulplanet.com/novel/contoh/chapter-1');
  await use(button('Masukkan ke antrean'));
  await use(link('Lihat impor'));
  await expect(button('Setujui dan terbitkan')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('120 tautan', { exact: false }).first()).toBeVisible();
  await inspect('impor-tinjau');
  await use(button('Setujui dan terbitkan'));
  await expect(page).toHaveURL(/\/admin\/karya\/1$/);
  await expect(heading('Novel Contoh')).toBeVisible();

  await page.goto('/admin/impor');
  await type(links, 'https://hangulplanet.com/novel/contoh');
  await use(button('Masukkan ke antrean'));
  await expect(page.getByText('Karya ini sudah ada.')).toBeVisible();
});

test('tanpa izin, pembaca hanya melihat keterangan karya dan tautan ke sumbernya', async ({ browser }) => {
  const other = await fresh(browser);
  const reader = watch(await other.newPage());
  await reader.goto('/daftar');
  await expect(reader.getByText('Pendaftaran sedang ditutup.', { exact: false })).toBeVisible();
  await inspectPage(reader, 'daftar-tutup');
  await page.goto('/admin/pengguna');
  await use(button('Buka pendaftaran'));
  await expect(page.getByText('Pendaftaran terbuka.', { exact: false })).toBeVisible();
  await reader.reload();
  await inspectPage(reader, 'daftar');
  await reader.getByLabel('Nama pengguna').fill('pembaca');
  await reader.getByLabel('Nama tampilan').fill('Pembaca Baru');
  await reader.getByLabel('Kata sandi').fill('sandi-pembaca-baru');
  await reader.getByRole('button', { name: 'Buat akun' }).click();
  await expect(reader.getByRole('heading', { level: 1, name: /Pembaca Baru$/ })).toBeVisible();
  await expect(reader.getByRole('link', { name: 'Kelola' })).toHaveCount(0);

  await reader.goto('/novel/1');
  await expect(reader.getByText('Halaman ini hanya memuat keterangan karya.', { exact: false })).toBeVisible();
  await expect(reader.getByRole('link', { name: 'Baca di HangulPlanet' })).toHaveAttribute('href', 'https://hangulplanet.com/novel/contoh');
  await inspectPage(reader, 'karya-tanpa-izin');
  await reader.goto('/novel/1/bab/1');
  await expect(reader.getByRole('heading', { name: 'Isi bab tidak tersedia di sini' })).toBeVisible();
  await expect(reader.getByRole('link', { name: 'Baca di situs aslinya' })).toHaveAttribute('href', 'https://hangulplanet.com/novel/contoh/chapter-1');
  await inspectPage(reader, 'bab-tanpa-izin');
  await other.close();
});

test('izin dicatat: dasar izin wajib diisi, lalu terjemahan aktif', async () => {
  await page.goto('/novel/1/bab/1');
  await expect(page.getByText('Izin karya ini belum diperiksa.', { exact: false })).toBeVisible();
  await inspect('bab-izin-belum-diperiksa');
  await use(link('Atur izin karya'));
  await expect(page).toHaveURL(/\/admin\/karya\/1#izin$/);
  const licensed = page.getByRole('radio', { name: /^Berizin/ });
  if (keyboard) {
    await page.getByRole('radio', { name: /^Belum diperiksa/ }).focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    await expect(licensed).toBeChecked();
  } else await licensed.tap();
  await use(button('Simpan perubahan'));
  await expect(page.getByText('Tulis dasar izinnya', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Dasar izin')).toBeFocused();
  await inspect('izin-kurang');
  await type(page.getByLabel('Dasar izin'), 'Izin contoh untuk tes.');
  const translate = page.getByRole('checkbox', { name: /Boleh diterjemahkan/ });
  await translate.focus();
  await translate.press('Space');
  await use(button('Simpan perubahan'));
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await expect(button('Terjemahkan semua bab')).toBeVisible();
});

test('halaman karya, daftar bab, dan perbarui', async () => {
  await use(link('Lihat halaman karya'));
  await expect(page.getByRole('heading', { level: 1, name: 'Novel Contoh' })).toBeVisible();
  await inspect('karya');
  await use(link('Lihat semua 120 bab'));
  await use(link('Halaman 2').first());
  await expect(link(/Judul 120/)).toBeVisible();
  await inspect('daftar-bab');
  await use(link('Halaman 1').first());
  await expect(link(/Judul 100\b/)).toBeVisible();
  await use(link('Kembali ke karya'));
  await use(button('Perbarui daftar bab'));
  const loading = page.getByText('Mengambil daftar bab.', { exact: false });
  await expect(loading).toBeVisible();
  await expect(loading).toBeHidden({ timeout: 15_000 });
});

test('membaca: teks asli dulu, terjemahan muncul setelah diminta, EN di paragraf yang sama', async () => {
  await use(link('Lanjut membaca (Bab 1)'));
  await expect(page).toHaveURL(/\/novel\/1\/bab\/1$/);
  await expect(paragraph(0)).toContainText('Chapter 1 paragraph 1.', { timeout: 15_000 });
  await inspect('baca-inggris');
  await expect(button('Terjemahan siap, tampilkan')).toBeVisible({ timeout: 15_000 });
  await expect(paragraph(0)).toContainText('Chapter 1 paragraph 1.');
  await inspect('terjemahan-siap');
  await use(button('Terjemahan siap, tampilkan'));
  await expect(paragraph(0)).toContainText('Terjemahan paragraf 1');
  await expect(page.getByRole('heading', { level: 1, name: /Judul Terjemahan/ })).toBeVisible();
  await inspect('baca-terjemahan');

  const edge = await readingEdge();
  await paragraph(20).evaluate((el, top) => window.scrollBy(0, el.getBoundingClientRect().top - top), edge);
  const before = await topOf(20);
  await use(button('EN: teks Inggris'));
  await expect(paragraph(20)).toContainText('Chapter 1 paragraph 21.');
  expect(Math.abs((await topOf(20)) - before)).toBeLessThanOrEqual(2);
  await expect(paragraph(20).locator('em').first()).toHaveText('old');
  await use(button('EN: teks Inggris'));
  await expect(paragraph(20)).toContainText('Terjemahan paragraf 21');
});

test('terjemahan baru sampai ke pembaca setelah disetujui', async ({ browser }) => {
  const other = await fresh(browser);
  const reader = watch(await other.newPage());
  await login(reader, 'pembaca', 'sandi-pembaca-baru');
  await reader.goto('/novel/1/bab/1');
  await expect(paragraph(0, reader)).toContainText('Chapter 1 paragraph 1.');
  await expect(reader.getByText('Terjemahan paragraf 1', { exact: false })).toHaveCount(0);

  const waiting = page.getByText('Terjemahan versi 1 menunggu tinjauan.', { exact: false });
  await expect(waiting).toBeVisible();
  await use(button('Setujui dan terbitkan'));
  await expect(waiting).toBeHidden();

  await reader.reload();
  await expect(paragraph(0, reader)).toContainText('Terjemahan paragraf 1');
  await other.close();
});

test('pengaturan baca diubah, ditutup dengan Escape, dan bertahan setelah dimuat ulang', async () => {
  const saved = () => page.waitForResponse((r) => r.url().endsWith('/api/prefs') && r.ok());
  await use(button('Pengaturan baca'));
  const dialog = page.getByRole('dialog', { name: 'Pengaturan Baca' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Night Ink' }).press('Space');
  await dialog.getByRole('slider', { name: 'Ukuran huruf' }).press('ArrowRight');
  await expect(dialog.getByText('20px', { exact: true })).toBeVisible();
  const stored = saved();
  await dialog.getByRole('button', { name: '1,9' }).press('Space');
  await inspect('pengaturan-baca');
  await stored;
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button('Pengaturan baca')).toBeFocused();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(paragraph(0)).toHaveCSS('font-size', '20px');
  await use(button('Pengaturan baca'));
  const restored = saved();
  await dialog.getByRole('button', { name: 'Sage Paper' }).press('Space');
  await restored;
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
  await use(second.getByRole('link', { name: 'Lanjut Bab 2', exact: true }), second);
  await expect(paragraph(last, second)).toBeInViewport();
  expect(Math.abs((await topOf(last, second)) - (await readingEdge(second)))).toBeLessThanOrEqual(2);

  // Perangkat kedua maju ke bab 3. Tab lama yang dimuat ulang di bab 2 tidak boleh menggesernya.
  const openedOn = (target: Page) => target.waitForResponse((r) => r.url().endsWith('/open') && r.ok());
  const third = openedOn(second);
  await use(second.getByRole('link', { name: 'Bab 3', exact: true }), second);
  await third;
  const reloaded = openedOn(page);
  await page.reload();
  await reloaded;
  await other.close();

  await use(link('Kembali ke Novel Contoh'));
  await expect(page.getByText(/^Bab 3 dari 120/)).toBeVisible();
  await use(link('Kembali ke Pustaka'));
  await expect(link('Lanjut Bab 3')).toBeVisible();
  await inspect('pustaka');
});

test('pengaturan AI: isian salah dijelaskan, API key tidak pernah dikirim ke browser', async () => {
  await use(link('Kelola'));
  await inspect('kelola');
  await use(link('AI'));
  await expect(page.getByText('Server AI tersambung, 2 model tersedia.')).toBeVisible();
  expect(await page.content()).not.toContain(API_KEY);
  await type(page.getByLabel('Batas bab per hari'), '0');
  await use(button('Simpan pengaturan'));
  await expect(page.getByText('Isi angka 1 sampai 1000.', { exact: false })).toBeVisible();
  await expect(page.getByText('Belum tersimpan. Periksa kolom yang diberi keterangan.')).toBeVisible();
  await expect(page.getByLabel('Batas bab per hari')).toHaveValue('0');
  await expect(page.getByLabel('Batas bab per hari')).toBeFocused();
  await inspect('pengaturan-ai');
  await type(page.getByLabel('Batas bab per hari'), '50');
  await type(page.getByLabel('Model cadangan'), 'model-b');
  await use(button('Simpan pengaturan'));
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Batas bab per hari')).toHaveValue('50');
  await expect(page.getByText(/dari 50 bab$/)).toBeVisible();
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
  await expect(heading('Bandingkan Model')).toBeVisible();
});

test('semua bab diambil dan diterjemahkan otomatis tanpa dibuka', async () => {
  await page.goto('/admin/ai');
  const all = page.getByRole('checkbox', { name: /^Ambil dan terjemahkan semua bab otomatis/ });
  await expect(all).not.toBeChecked();
  if (keyboard) await all.press('Space');
  else await all.tap();
  await use(button('Simpan pengaturan'));
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await inspect('pengaturan-ai-otomatis');

  await page.goto('/admin/karya/1');
  const translated = async () => {
    await page.reload();
    return Number((await page.getByText(/^\d+ dari 120 bab sudah diterjemahkan\./).textContent())!.match(/\d+/)![0]);
  };
  const before = await translated();
  await expect.poll(translated, { timeout: 30_000 }).toBeGreaterThanOrEqual(before + 5);
  await inspect('kelola-karya-otomatis');
  // Bab 8 belum pernah dibuka dan bukan bab yang disiapkan di depan posisi baca.
  await page.goto('/novel/1/bab/8');
  await expect(paragraph(0)).toContainText('Terjemahan paragraf 1');
});

test('alamat yang salah dijelaskan', async () => {
  const before = problems.length;
  const res = await page.goto('/novel/1/bab/999');
  expect(res!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
  await inspect('tidak-ditemukan');
  problems.length = before; // Browser selalu mencatat jawaban 404 sebagai galat.
  await use(link('Kembali ke Pustaka'));
  await expect(heading(/^Selamat /)).toBeVisible();
});

test('login berhasil walau JavaScript belum siap', async ({ browser }) => {
  const { baseURL } = test.info().project.use;
  const plain = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const early = await plain.newPage();
  await early.goto('/login');
  await early.getByLabel('Nama pengguna atau email').fill(USERNAME);
  await early.getByLabel('Kata sandi').fill(PASSWORD);
  await early.getByRole('button', { name: 'Masuk' }).click();
  await expect(early.getByRole('heading', { level: 1, name: /^Selamat / })).toBeVisible();
  await plain.close();
});

test('tanpa login, isi tidak bocor', async ({ browser }) => {
  const stranger = await fresh(browser);
  for (const path of ['/', '/jelajah', '/cari', '/novel/1', '/novel/1/bab', '/novel/1/bab/1', '/pengaturan', '/admin', '/admin/karya/1']) {
    const res = await stranger.request.get(path);
    expect(res.url()).toMatch(/\/login$/);
    expect(await res.text()).not.toMatch(/Novel Contoh|Terjemahan paragraf|Chapter 1 paragraph/);
  }
  const origin = test.info().project.use.baseURL!;
  // Cookie karangan melewati proxy, tetapi tidak melewati pemeriksaan sesi.
  const visitors: Record<string, string>[] = [{}, { cookie: '__Host-sesi=karangan' }];
  for (const headers of visitors) {
    expect((await stranger.request.get('/api/chapters/1/state', { headers })).status()).toBe(401);
    expect((await stranger.request.get('/api/arsip', { headers })).status()).toBe(401);
    expect((await stranger.request.get('/api/works/1/chapters', { headers })).status()).toBe(401);
    expect((await stranger.request.post('/api/chapters/1/open', { headers: { ...headers, origin } })).status()).toBe(401);
    expect((await stranger.request.post('/api/admin/unggah', { headers: { ...headers, origin }, data: {} })).status()).toBe(401);
  }
  const page1 = await stranger.request.get('/novel/1/bab/1', { headers: { cookie: '__Host-sesi=karangan' } });
  expect(await page1.text()).not.toMatch(/Novel Contoh|Terjemahan paragraf|Chapter 1 paragraph/);
  await stranger.close();
});

test('tidak ada galat di console dan tidak ada permintaan ke situs lain', () => expect(problems).toEqual([]));
