import { expect, test, type Page } from '@playwright/test';
import { API_KEY, PASSWORD } from './constants';
import { inspectPage, problems, watch } from './checks';
import { LONG_TITLE } from './seed';

test.describe.configure({ mode: 'serial' });
let page: Page;

test.beforeAll(async ({ browser }) => {
  page = watch(await (await browser.newContext(test.info().project.use)).newPage());
  await page.goto('/login');
  await page.getByLabel('Kata sandi').fill(PASSWORD);
  await page.getByRole('button', { name: 'Masuk' }).tap();
  await expect(page.getByRole('heading', { name: 'Novel Saya' })).toBeVisible();
});

test('rak: judul panjang, nomor empat digit, dan pemberitahuan', async () => {
  await expect(page.getByRole('heading', { name: LONG_TITLE })).toBeVisible();
  await expect(page.getByText('Bab 1234 dari 1300 bab')).toBeVisible();
  await expect(page.getByText('Belum ada bab', { exact: true })).toBeVisible();
  await expect(page.getByText('API key belum diisi, jadi bab belum bisa diterjemahkan.')).toBeVisible();
  await inspectPage(page, 'rak');
});

test('situs menolak: bab yang belum diambil menunjukkan jalan ke rak buku', async () => {
  await page.goto('/novel/2/bab/89');
  await expect(page.getByText('HangulPlanet menolak permintaan (403).')).toBeVisible();
  await inspectPage(page, 'bab-situs-menolak');
  await page.getByRole('link', { name: 'Buka rak buku' }).tap();
  await expect(page.getByRole('heading', { name: 'Novel Saya' })).toBeVisible();
});

test('situs menolak: Coba lagi menghilangkan pemberitahuan', async () => {
  await expect(page.getByText('HangulPlanet menolak permintaan (403).')).toBeVisible();
  await page.getByRole('button', { name: 'Coba lagi' }).tap();
  await expect(page.getByText('HangulPlanet menolak permintaan (403).')).toBeHidden();
});

test('bab yang gagal diambil bisa diambil lagi', async () => {
  await page.goto('/novel/2/bab/90');
  await expect(page.getByText('Bab belum bisa diambil. Isi bab tidak ditemukan di halaman HangulPlanet.')).toBeVisible();
  await page.getByRole('button', { name: 'Coba ambil lagi' }).tap();
  await expect(page.getByText('Chapter 90 paragraph 1.', { exact: false })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('link', { name: 'Bab 89' }).tap();
  await expect(page).toHaveURL(/\/bab\/89$/);
  await page.goto('/');
});

test('novel tanpa bab dijelaskan, dan novel panjang langsung ke halaman bab terakhir', async () => {
  await page.getByRole('link', { name: 'Novel Tanpa Bab' }).tap();
  await expect(page.getByText('Belum ada bab yang bisa dibaca gratis di HangulPlanet.')).toBeVisible();
  await inspectPage(page, 'novel-kosong');
  await page.getByRole('link', { name: 'Novel Saya' }).tap();
  await page.getByRole('link', { name: LONG_TITLE, exact: true }).tap();
  await expect(page.getByRole('link', { name: '1201 sampai 1300' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Gagal', { exact: true })).toHaveCount(2);
  await inspectPage(page, 'novel-panjang');
});

test('bab gagal: API key kosong diarahkan ke pengaturan, lalu bisa dicoba lagi', async () => {
  await page.getByRole('link', { name: 'Lanjut bab 1234' }).tap();
  await expect(page.getByText('Belum diterjemahkan. AI tidak menerjemahkan 3 dari 12 paragraf.')).toBeVisible();
  await inspectPage(page, 'bab-gagal');
  await page.getByRole('button', { name: 'Coba terjemahkan lagi' }).tap();
  await expect(page.getByText('API key belum diisi, jadi bab belum bisa diterjemahkan.')).toBeVisible();
  await inspectPage(page, 'bab-tanpa-kunci');
  await page.getByRole('link', { name: 'Buka pengaturan' }).tap();
  await expect(page.getByText('Daftar model belum bisa diambil. API key belum diisi.')).toBeVisible();
  await page.getByLabel('API key').fill(API_KEY);
  await page.getByLabel('Batas bab per hari').fill('1');
  await page.getByRole('button', { name: 'Simpan pengaturan' }).tap();
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await expect(page.getByText('Server AI tersambung, 2 model tersedia.')).toBeVisible();
  await expect(page.getByText('API key belum diisi', { exact: false })).toBeHidden();
  await page.goto('/novel/1/bab/1234');
  await expect(page.getByText('Terjemahan paragraf 1 ', { exact: false }).or(page.getByRole('button', { name: 'Terjemahan siap, tampilkan' }))).toBeVisible({ timeout: 20_000 });
});

test('batas harian: bab berikutnya tetap bisa dibaca dalam bahasa Inggris', async () => {
  await page.getByRole('link', { name: 'Bab 1235' }).tap();
  await expect(page.getByText('Batas harian tercapai. Terjemahan lanjut pukul 00.00 WIB.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Seeded paragraph 1.', { exact: false })).toBeVisible();
  await inspectPage(page, 'batas-harian');
  await page.getByRole('link', { name: 'Bab 1234' }).tap();
  await expect(page).toHaveURL(/\/bab\/1234$/);
});

test('bab terakhir: kembali ke daftar bab', async () => {
  await page.goto(page.url().replace(/\d+$/, '1300'));
  await page.getByRole('link', { name: 'Daftar bab' }).tap();
  await expect(page.getByRole('heading', { name: '1300 bab' })).toBeVisible();
});

test('tidak ada galat di console dan tidak ada permintaan ke situs lain', () => expect(problems).toEqual([]));
