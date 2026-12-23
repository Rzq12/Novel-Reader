import { expect, test, type Page } from '@playwright/test';
import { API_KEY } from './constants';
import { fresh, inspectPage, login, problems, watch } from './checks';
import { LONG_TITLE } from './seed';

test.describe.configure({ mode: 'serial' });
let page: Page;
const NO_KEY = 'API key belum diisi, jadi bab belum bisa diterjemahkan.';
const REFUSED = 'HangulPlanet menolak permintaan (403).';

test.beforeAll(async ({ browser }) => {
  page = watch(await (await fresh(browser)).newPage());
  await login(page);
});

test('pustaka: judul panjang, nomor empat digit, dan pemberitahuan', async () => {
  await expect(page.getByRole('heading', { name: LONG_TITLE }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lanjut Bab 1234' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Novel Tanpa Bab' })).toBeVisible();
  await expect(page.getByText(NO_KEY)).toBeVisible();
  await inspectPage(page, 'pustaka-sulit');
});

test('situs menolak: bab yang belum diambil menunjukkan jalan ke Kelola', async () => {
  await page.goto('/novel/2/bab/89');
  await expect(page.getByText(REFUSED)).toBeVisible();
  await inspectPage(page, 'bab-situs-menolak');
  await page.getByRole('link', { name: 'Buka Kelola' }).tap();
  await expect(page.getByRole('heading', { level: 1, name: 'Kelola' })).toBeVisible();
});

test('situs menolak: Coba lagi menghilangkan pemberitahuan', async () => {
  await expect(page.getByText(REFUSED)).toBeVisible();
  await page.getByRole('button', { name: 'Coba lagi' }).tap();
  await expect(page.getByText(REFUSED)).toBeHidden();
});

test('bab yang gagal diambil bisa diambil lagi', async () => {
  await page.goto('/novel/2/bab/90');
  await expect(page.getByText('Bab belum bisa diambil. Isi bab tidak ditemukan di halaman HangulPlanet.')).toBeVisible();
  await page.getByRole('button', { name: 'Coba ambil lagi' }).tap();
  await expect(page.getByText('Chapter 90 paragraph 1.', { exact: false })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('link', { name: 'Bab 89', exact: true }).tap();
  await expect(page).toHaveURL(/\/bab\/89$/);
});

test('karya tanpa bab dijelaskan, dan karya panjang langsung ke halaman bab terakhir', async () => {
  await page.goto('/novel/3');
  await expect(page.getByText('Belum ada bab yang bisa dibaca gratis di HangulPlanet.')).toBeVisible();
  await inspectPage(page, 'karya-kosong');
  await page.goto('/novel/1/bab');
  await expect(page.getByRole('link', { name: 'Halaman 13' }).first()).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText(/Gagal/)).toHaveCount(2);
  await inspectPage(page, 'daftar-bab-panjang');
});

test('bab gagal: API key kosong diarahkan ke pengaturan AI, lalu bisa dicoba lagi', async () => {
  await page.getByRole('link', { name: 'Lanjut Bab 1234' }).tap();
  await expect(page.getByText('Belum diterjemahkan. AI tidak menerjemahkan 3 dari 12 paragraf.')).toBeVisible();
  await inspectPage(page, 'bab-gagal');
  await page.getByRole('button', { name: 'Coba terjemahkan lagi' }).tap();
  await expect(page.getByText(NO_KEY)).toBeVisible();
  await inspectPage(page, 'bab-tanpa-kunci');
  await page.getByRole('link', { name: 'Buka pengaturan AI' }).tap();
  await expect(page.getByText('Daftar model belum bisa diambil. API key belum diisi.')).toBeVisible();
  await page.getByLabel('API key').fill(API_KEY);
  await page.getByLabel('Batas bab per hari').fill('1');
  await page.getByRole('button', { name: 'Simpan pengaturan' }).tap();
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await expect(page.getByText('Server AI tersambung, 2 model tersedia.')).toBeVisible();
  await expect(page.getByText('API key belum diisi', { exact: false })).toBeHidden();
  await page.goto('/novel/1/bab/1234');
  await expect(
    page.getByText('Terjemahan paragraf 1 ', { exact: false }).or(page.getByRole('button', { name: 'Terjemahan siap, tampilkan' })),
  ).toBeVisible({ timeout: 20_000 });
});

test('batas harian: bab berikutnya tetap bisa dibaca dalam bahasa Inggris', async () => {
  await page.getByRole('link', { name: 'Bab 1235', exact: true }).tap();
  await expect(page.getByText('Batas harian tercapai. Terjemahan lanjut pukul 00.00 WIB.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Seeded paragraph 1.', { exact: false })).toBeVisible();
  await inspectPage(page, 'batas-harian');
  await page.getByRole('link', { name: 'Bab 1234', exact: true }).tap();
  await expect(page).toHaveURL(/\/bab\/1234$/);
});

test('daftar bab di halaman baca mencari dan membuka bab lain', async () => {
  await page.getByRole('button', { name: 'Daftar bab' }).tap();
  const dialog = page.getByRole('dialog', { name: 'Daftar Bab' });
  await expect(dialog.getByRole('link', { name: /^1234/ })).toHaveAttribute('aria-current', 'page');
  await dialog.getByLabel('Cari nomor atau judul bab').fill('1300');
  await inspectPage(page, 'pilih-bab');
  await dialog.getByRole('link', { name: /^1300/ }).tap();
  await expect(page).toHaveURL(/\/bab\/1300$/);
  await expect(page.getByText('Ini bab terakhir yang tersedia.')).toBeVisible();
  await page.getByRole('link', { name: 'Halaman karya' }).tap();
  await expect(page.getByRole('heading', { level: 1, name: LONG_TITLE })).toBeVisible();
});

test('tidak ada galat di console dan tidak ada permintaan ke situs lain', () => expect(problems).toEqual([]));
