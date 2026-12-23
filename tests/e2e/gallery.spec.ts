import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { READER } from './constants';
import { fresh, inspectPage, login, problems, watch } from './checks';

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser }) => {
  context = await fresh(browser);
  page = watch(await context.newPage());
});
test.afterAll(() => context.close());

/** Isi rancangan Stitch, dibuka sebagai pembaca. Halaman baca di akhir karena membukanya mengubah riwayat. */
const SCREENS: [name: string, path: string][] = [
  ['pustaka', '/'],
  ['jelajah', '/jelajah'],
  ['cari', '/cari?q=the'],
  ['penanda', '/penanda'],
  ['riwayat', '/riwayat'],
  ['pengaturan', '/pengaturan'],
  ['bacaan', '/pengaturan/bacaan'],
  ['karya', '/novel/1'],
  ['daftar-bab', '/novel/1/bab'],
  ['komik', '/komik/7'],
  ['baca', '/novel/1/bab/14'],
  ['baca-komik', '/komik/7/bab/1'],
];

test('tampilan sama dengan gambar acuan, terang dan gelap', async () => {
  test.setTimeout(120_000);
  await page.goto('/login');
  await expect(page).toHaveScreenshot('login-terang.png');
  await login(page, READER.username, READER.password);
  for (const [name, path] of SCREENS) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (const [scheme, suffix] of [['light', 'terang'], ['dark', 'gelap']] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await expect.soft(page).toHaveScreenshot(`${name}-${suffix}.png`);
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await inspectPage(page, `galeri-${name}`);
  }
});

test('mencari dan menyaring karya', async () => {
  await page.goto('/cari');
  await page.getByLabel('Cari di katalog dan pustaka').fill('observatory');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(page.getByText('1 karya', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Letters from the Observatory', exact: true })).toBeVisible();
  await page.goto('/cari?jenis=komik');
  await expect(page.getByText('1 karya', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mercusuar Terakhir', exact: true })).toBeVisible();
  await page.getByLabel('Genre').selectOption({ label: 'Petualangan (1)' });
  await page.getByRole('button', { name: 'Terapkan' }).click();
  await expect(page).toHaveURL(/genre=petualangan/);
  await page.goto('/cari?q=tidak-ada-judul-seperti-ini');
  await expect(page.getByText('0 karya', { exact: true })).toBeVisible();
});

test('menyimpan karya ke pustaka dan melepasnya lagi', async () => {
  await page.goto('/komik/7');
  await page.getByRole('button', { name: 'Simpan ke Pustaka' }).click();
  await expect(page.getByRole('button', { name: 'Tersimpan' })).toBeVisible();
  await page.goto('/penanda?tab=karya');
  await expect(page.getByRole('link', { name: 'Mercusuar Terakhir', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hapus Mercusuar Terakhir dari simpanan' }).click();
  await expect(page.getByRole('link', { name: 'Mercusuar Terakhir', exact: true })).toBeHidden();
});

test('menandai bab dan kembali ke paragraf yang sama', async () => {
  await page.goto('/novel/4/bab/5');
  await page.locator('[data-p="9"]').evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 100));
  const marked = page.waitForResponse((r) => r.url().endsWith('/mark') && r.ok());
  await page.getByRole('button', { name: 'Tandai bab ini' }).click();
  const { paragraph } = (await marked).request().postDataJSON() as { paragraph: number };
  await expect(page.getByRole('button', { name: 'Tandai bab ini' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/penanda');
  await page.getByRole('link', { name: /^Bab 5 · / }).click();
  await expect(page).toHaveURL(new RegExp(`/novel/4/bab/5#p${paragraph}$`));
  await expect(page.locator(`[data-p="${paragraph}"]`)).toBeInViewport();
  await page.goto('/penanda');
  await page.getByRole('button', { name: 'Hapus penanda bab 5 The Tidal Archive' }).click();
  await expect(page.getByRole('link', { name: /^Bab 5 · / })).toBeHidden();
});

test('komik: gulir, per halaman, dan lanjut ke bab berikutnya', async () => {
  await page.goto('/komik/7/bab/1');
  const first = page.getByRole('img', { name: 'Halaman 1 dari 6' });
  await expect(first).toBeVisible();
  // Gambar menyesuaikan lebar kolom tanpa mengubah perbandingan sisinya.
  const { shown, real } = await first.evaluate((el: HTMLImageElement) => ({ shown: el.clientWidth / el.clientHeight, real: el.naturalWidth / el.naturalHeight }));
  expect(Math.abs(shown - real)).toBeLessThan(0.01);
  // Halaman yang jauh belum dimuat, jadi memori tetap kecil.
  await expect(page.getByRole('img', { name: 'Halaman 6 dari 6' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Pengaturan baca' }).click();
  await page.getByRole('button', { name: 'Per halaman' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Halaman 1 dari 6', { exact: true })).toBeVisible();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/progress') && r.ok());
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Halaman 3 dari 6', { exact: true })).toBeVisible();
  expect((await saved).request().postDataJSON()).toMatchObject({ paragraph: 2 });
  await inspectPage(page, 'komik-per-halaman');
  await page.reload();
  await expect(page.getByText('Halaman 3 dari 6', { exact: true })).toBeVisible();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/\/komik\/7\/bab\/2$/);

  await page.getByRole('button', { name: 'Pengaturan baca' }).click();
  await page.getByRole('button', { name: 'Gulir ke bawah' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('img', { name: 'Halaman 1 dari 6' })).toBeVisible();
});

test('riwayat mencatat bacaan dan bisa dihapus tanpa menghapus posisi', async () => {
  await page.goto('/riwayat');
  await expect(page.getByRole('link', { name: 'Mercusuar Terakhir', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Hapus riwayat' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hapus semua riwayat baca?' });
  await dialog.getByRole('button', { name: 'Batal' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Hapus riwayat' }).click();
  await dialog.getByRole('button', { name: 'Hapus riwayat' }).click();
  await expect(page.getByRole('heading', { name: 'Belum ada riwayat' })).toBeVisible();
  await page.goto('/novel/2');
  await expect(page.getByRole('link', { name: 'Lanjut membaca (Bab 8)' })).toBeVisible();
});

test('profil, tema, dan arsip', async () => {
  await page.goto('/pengaturan');
  await page.getByLabel('Nama tampilan').fill('Clara O.');
  await page.getByRole('button', { name: 'Simpan profil' }).click();
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  const stored = page.waitForResponse((r) => r.url().endsWith('/api/prefs') && r.ok());
  await page.getByRole('button', { name: /^Night Ink/ }).click();
  await stored;
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const archive = await (await page.request.get('/api/arsip')).json();
  expect(JSON.stringify(archive)).toContain('The Salt-Glass Cartographer');
  expect(JSON.stringify(archive)).not.toMatch(/scrypt|argon|password/i);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /Clara O\.$/ })).toBeVisible();
});

test('pembaca tidak bisa membuka Kelola maupun mengubah isi lewat API', async () => {
  const before = problems.length;
  for (const path of ['/admin', '/admin/karya', '/admin/karya/1', '/admin/impor', '/admin/pengguna', '/admin/ai']) {
    const res = await page.goto(path);
    expect(res!.status(), path).toBe(404);
  }
  problems.length = before; // Browser selalu mencatat jawaban 404 sebagai galat.
  const origin = test.info().project.use.baseURL!;
  const post = (path: string, data: unknown) => page.request.post(path, { headers: { origin }, data });
  expect((await post('/api/admin/unggah', { novelId: 1, total: 1 })).status()).toBe(403);
  expect((await post('/api/chapters/1/retry', {})).status()).toBe(403);
  expect((await page.request.get('/api/models')).status()).toBe(403);
});

test('keluar dari akun menutup semua halaman', async () => {
  await page.goto('/pengaturan');
  await page.getByRole('button', { name: 'Keluar dari akun' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/novel/1');
  await expect(page).toHaveURL(/\/login$/);
});

test('tidak ada galat di console dan tidak ada permintaan ke situs lain', () => expect(problems).toEqual([]));
