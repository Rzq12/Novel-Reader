import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { zipSync } from 'fflate';
import sharp from 'sharp';
import { READER } from './constants';
import { fresh, inspectPage, login, problems, watch } from './checks';

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let readerContext: BrowserContext;
let reader: Page;

test.beforeAll(async ({ browser }) => {
  context = await fresh(browser);
  page = watch(await context.newPage());
  await login(page);
  readerContext = await fresh(browser);
  reader = watch(await readerContext.newPage());
  await login(reader, READER.username, READER.password);
});
test.afterAll(async () => {
  await context.close();
  await readerContext.close();
});

const button = (name: string) => page.getByRole('button', { name, exact: true });
const link = (name: string) => page.getByRole('link', { name, exact: true });
/** Halaman yang memang tidak ada selalu dicatat browser sebagai galat, jadi catatannya dikembalikan. */
async function missing(target: Page, path: string): Promise<void> {
  const before = problems.length;
  expect((await target.goto(path))!.status(), path).toBe(404);
  problems.length = before;
}
/** Berkas yang ditolak server juga dicatat browser sebagai galat. */
async function uploaded(summary: string): Promise<void> {
  await expect(page.getByText(summary)).toBeVisible({ timeout: 15_000 });
  const refused = problems.filter((text) => text.includes('/bab ') && text.includes('status of 400'));
  expect(refused).toHaveLength(1);
  problems.splice(problems.indexOf(refused[0]!), 1);
}
const picture = (color: string, height = 900) =>
  sharp({ create: { width: 600, height, channels: 3, background: color } })
    .png()
    .toBuffer();

test('semua halaman Kelola rapi, terang dan gelap', async () => {
  test.setTimeout(120_000);
  const pages = ['', '/karya', '/karya/baru', '/karya/1', '/karya/1/bab', '/karya/1/istilah', '/impor', '/terjemahan', '/taksonomi', '/sumber', '/pengguna', '/ai', '/ai/uji'];
  for (const path of pages) {
    const res = await page.goto(`/admin${path}`);
    expect(res!.status(), path).toBe(200);
    await inspectPage(page, `kelola${path.replaceAll('/', '-')}`);
  }
  await page.goto('/admin');
  await expect(page).toHaveScreenshot('kelola.png');
});

test('novel baru: data diperiksa, naskah diunggah, lalu diterbitkan', async () => {
  await page.goto('/admin');
  await link('Tambah karya').click();
  await button('Simpan dan tambah bab').click();
  await expect(page.getByText('Judul tidak boleh kosong.')).toBeVisible();
  await expect(page.getByLabel('Judul', { exact: true })).toBeFocused();
  await page.getByLabel('Judul', { exact: true }).fill('Kapal Kertas');
  await page.getByLabel('Penulis').fill('Tim Uji');
  await page.getByLabel('Genre').fill('Petualangan, Fabel');
  await page.getByLabel('Bahasa naskah').selectOption('id');
  await page.getByRole('radio', { name: /^Milik sendiri/ }).check();
  await page.getByLabel('Dasar izin').fill('Ditulis untuk tes.');
  await page.getByLabel('Unggah sampul').setInputFiles({ name: 'sampul.png', mimeType: 'image/png', buffer: await picture('#336699') });
  await expect(page.getByText('Ganti', { exact: true })).toBeVisible();
  await button('Simpan dan tambah bab').click();
  await expect(page).toHaveURL(/\/admin\/karya\/8\/bab$/);

  const text = (name: string, body: string) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(body) });
  await page.getByLabel(/^Berkas .txt/).setInputFiles([
    text('002 - Pelabuhan.txt', 'Paragraf pertama bab dua.\n\nParagraf kedua.'),
    text('001 - Berangkat.txt', 'Kapal itu dilipat dari koran lama.\n\n<script>alert(1)</script> hanya tulisan biasa.'),
    text('tanpa nomor.txt', 'Isi tanpa nomor bab.'),
  ]);
  await button('Unggah').click();
  await uploaded('3 dari 3 berkas, 1 gagal.');
  await expect(page.getByText('Nama berkas harus memuat nomor bab', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: /Berangkat/ })).toBeVisible();
  await missing(reader, '/novel/8');

  await button('Terbitkan semua draf').click();
  await expect(page.getByText('Draf', { exact: true })).toHaveCount(0);
  await link('Data karya').click();
  await button('Terbitkan karya').click();
  await expect(button('Tarik dari katalog')).toBeVisible();

  await reader.goto('/novel/8');
  await reader.getByRole('link', { name: 'Mulai membaca (Bab 1)' }).click();
  await expect(reader.getByText('Kapal itu dilipat dari koran lama.')).toBeVisible();
  // Naskah yang memuat kode ditampilkan sebagai tulisan, tidak dijalankan.
  await expect(reader.getByText('<script>alert(1)</script> hanya tulisan biasa.')).toBeVisible();
});

test('bab disunting, nomor ganda ditolak, dan bab bisa dihapus', async () => {
  await page.goto('/admin/karya/8/bab');
  await page.getByRole('link', { name: /Pelabuhan/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bab 2' })).toBeVisible();
  await page.getByLabel('Nomor').fill('1');
  await button('Simpan bab').click();
  await expect(page.getByText('Bab 1 sudah ada.')).toBeVisible();
  await page.getByLabel('Nomor').fill('3');
  await page.getByLabel('Judul', { exact: true }).fill('Pelabuhan Tua');
  await button('Simpan bab').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bab 3' })).toBeVisible();
  await inspectPage(page, 'kelola-isi-bab');
  await button('Hapus bab').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus bab' }).click();
  await expect(page).toHaveURL(/\/admin\/karya\/8\/bab$/);
  await expect(page.getByRole('link', { name: /Pelabuhan/ })).toHaveCount(0);
});

test('komik: arsip ZIP diunggah berurutan, berkas palsu ditolak, urutan bisa diubah', async () => {
  await page.goto('/admin/karya/7/bab');
  const zip = zipSync({
    'bab/10.png': new Uint8Array(await picture('#cc3344', 700)),
    'bab/2.png': new Uint8Array(await picture('#33aa66', 800)),
    'bab/palsu.png': new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')),
    'bab/catatan.txt': new Uint8Array(Buffer.from('diabaikan')),
  });
  await page.getByLabel('Judul bab (boleh kosong)').fill('Turun Hujan');
  await page.getByLabel('Gambar, ZIP, atau CBZ').setInputFiles({ name: 'bab-3.cbz', mimeType: 'application/zip', buffer: Buffer.from(zip) });
  await button('Unggah').click();
  await uploaded('3 dari 3 berkas, 1 gagal.');
  await expect(page.getByText('palsu.png', { exact: false })).toBeVisible();

  await page.getByRole('link', { name: /Turun Hujan/ }).click();
  await expect(page.getByText(/^1 · 600×800/)).toBeVisible();
  await expect(page.getByText(/^2 · 600×700/)).toBeVisible();
  await inspectPage(page, 'kelola-halaman-komik');
  await button('Mundurkan halaman 1').click();
  await button('Simpan susunan').click();
  await expect(page.getByText(/^1 · 600×700/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^1 · 600×700/)).toBeVisible();

  // Gambar bab draf tidak bisa diambil pembaca walau alamatnya diketahui.
  const address = (await page.getByRole('img', { name: 'Halaman 1', exact: true }).getAttribute('src'))!;
  expect((await page.request.get(address)).status()).toBe(200);
  expect((await reader.request.get(address)).status()).toBe(404);
  await missing(reader, '/komik/7/bab/3');
  await button('Terbitkan bab').click();
  await expect(button('Jadikan draf')).toBeVisible();
  expect((await reader.request.get(address)).status()).toBe(200);
  await reader.goto('/komik/7/bab/3');
  await expect(reader.getByRole('img', { name: 'Halaman 1 dari 2' })).toBeVisible();
});

test('terjemahan: versi AI ditolak, suntingan manusia disetujui, pembaca melihat hasilnya', async () => {
  await page.goto('/admin/karya/2');
  await page.getByRole('checkbox', { name: /Boleh diterjemahkan/ }).check();
  await button('Simpan perubahan').click();
  await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  await page.goto('/admin/karya/2/istilah');
  await inspectPage(page, 'kelola-istilah');
  await page.goto('/admin/karya/2/bab');
  await page.getByRole('link', { name: /The Ash-Gate/ }).click();
  await button('Terjemahkan bab').click();
  await expect(page.getByRole('heading', { name: 'Versi 1' })).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText('Perlu ditinjau', { exact: true })).toBeVisible();
  await inspectPage(page, 'kelola-tinjau');

  await reader.goto('/novel/2/bab/8');
  await expect(reader.locator('[data-p="0"]')).toContainText('By the time Mara');

  await page.getByLabel('Alasan menolak').fill('Terlalu kaku.');
  await button('Tolak').click();
  await expect(page.getByText('Ditolak', { exact: true })).toBeVisible();
  await expect(page.getByText('Terlalu kaku.', { exact: false })).toBeVisible();

  await page.getByText('Sunting terjemahan sendiri').click();
  await page.getByLabel('Judul terjemahan').fill('Gerbang Abu');
  await page.getByLabel('Isi terjemahan').fill('Hanya satu paragraf.');
  await button('Simpan sebagai versi baru').click();
  await expect(page.getByRole('heading', { name: 'Versi 2' })).toBeVisible();
  // Terjemahan yang kurang paragrafnya tidak boleh terbit.
  await button('Setujui dan terbitkan').click();
  await expect(page.getByText('Terjemahan belum lengkap, jadi belum bisa diterbitkan.')).toBeVisible();

  const paragraphs = Array.from({ length: 30 }, (_, i) => `Paragraf hasil suntingan nomor ${i + 1}.`);
  await page.getByLabel('Isi terjemahan').fill(paragraphs.join('\n\n'));
  await button('Simpan sebagai versi baru').click();
  const third = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Versi 3' }) });
  await third.getByRole('button', { name: 'Setujui dan terbitkan' }).click();
  await expect(third.getByText('Terbit', { exact: true })).toBeVisible();

  await reader.reload();
  await expect(reader.getByRole('heading', { level: 1, name: /Gerbang Abu/ })).toBeVisible();
  await expect(reader.locator('[data-p="0"]')).toContainText('Paragraf hasil suntingan nomor 1.');
});

test('bacaan pribadi: admin membaca terjemahannya tanpa tinjauan, pembaca lain tidak melihat isinya', async () => {
  const rights = async (name: RegExp) => {
    await page.getByRole('radio', { name }).check();
    await button('Simpan perubahan').click();
    await expect(page.getByText('Tersimpan.', { exact: true })).toBeVisible();
  };
  const first = page.locator('[data-p="0"]');
  await page.goto('/admin/karya/3');
  await rights(/^Belum diperiksa/);
  await page.goto('/novel/3/bab/19');
  await expect(page.getByText('Bab ini belum diterjemahkan. Izin karya ini belum diperiksa.')).toBeVisible();
  await expect(first).toContainText('By the time Mara');
  await inspectPage(page, 'baca-izin-belum-diperiksa');

  await link('Atur izin karya').click();
  await expect(page).toHaveURL(/\/admin\/karya\/3#izin$/);
  await rights(/^Bacaan pribadi/);
  await expect(page.getByRole('checkbox', { name: /Boleh diterjemahkan/ })).toHaveCount(0);
  await expect(button('Terjemahkan semua bab')).toBeVisible();
  await expect(button('Terbitkan yang tanpa peringatan')).toHaveCount(0);
  await inspectPage(page, 'kelola-bacaan-pribadi');

  await page.goto('/novel/3/bab/19');
  await expect(button('Terjemahan siap, tampilkan')).toBeVisible({ timeout: 25_000 });
  await button('Terjemahan siap, tampilkan').click();
  await expect(first).toContainText('Terjemahan paragraf 1');
  await expect(page.getByText('menunggu tinjauan', { exact: false })).toHaveCount(0);
  await inspectPage(page, 'baca-pribadi');
  await page.goto('/admin/terjemahan');
  await expect(page.getByText('Letters from the Observatory')).toHaveCount(0);

  await reader.goto('/novel/3/bab/19');
  await expect(reader.getByRole('heading', { name: 'Isi bab tidak tersedia di sini' })).toBeVisible();
  await expect(reader.getByRole('heading', { level: 1, name: /Letter from the North Dome/ })).toBeVisible();
  await expect(reader.locator('[data-p]')).toHaveCount(0);
  await expect(reader.getByRole('link', { name: 'Atur izin karya' })).toHaveCount(0);
  expect(await reader.content()).not.toContain('Terjemahan paragraf');
  await inspectPage(reader, 'bab-pribadi-pembaca');
});

test('karya ditarik, dihapus, lalu dipulihkan tanpa kehilangan bab', async () => {
  await page.goto('/admin/karya/8');
  await button('Tarik dari katalog').click();
  await expect(button('Terbitkan karya')).toBeVisible();
  await missing(reader, '/novel/8');
  await button('Hapus karya').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus karya' }).click();
  await expect(page.getByText('Karya ini sudah dihapus dan tidak terlihat oleh siapa pun.')).toBeVisible();
  await page.goto('/admin/karya?saring=sampah');
  await expect(link('Kapal Kertas')).toBeVisible();
  await button('Pulihkan').click();
  await page.goto('/admin/karya/8/bab');
  await expect(page.getByRole('link', { name: /Berangkat/ })).toBeVisible();
});

test('pendaftaran tertutup dari awal, lalu dibuka dan ditutup lagi oleh admin', async ({ browser }) => {
  const visitor = await fresh(browser);
  const guest = watch(await visitor.newPage());
  const signUp = guest.getByRole('link', { name: 'Daftar', exact: true });
  await guest.goto('/login');
  await expect(guest.getByRole('button', { name: 'Masuk' })).toBeVisible();
  await expect(signUp).toHaveCount(0);

  await page.goto('/admin/pengguna');
  await button('Buka pendaftaran').click();
  await expect(page.getByText('Pendaftaran terbuka.', { exact: false })).toBeVisible();
  await guest.reload();
  await signUp.click();
  await expect(guest.getByRole('button', { name: 'Buat akun' })).toBeVisible();

  await button('Tutup pendaftaran').click();
  await expect(page.getByText('Pendaftaran ditutup.', { exact: false })).toBeVisible();
  // Formulir yang terlanjur terbuka pun ditolak.
  await guest.getByLabel('Nama pengguna').fill('terlambat');
  await guest.getByLabel('Nama tampilan').fill('Terlambat');
  await guest.getByLabel('Kata sandi').fill('sandi-terlambat');
  await guest.getByRole('button', { name: 'Buat akun' }).click();
  await expect(guest.getByText('Pendaftaran sedang ditutup.', { exact: false })).toBeVisible();
  await visitor.close();
});

test('pengguna yang dinonaktifkan langsung keluar', async () => {
  await page.goto('/admin/pengguna');
  await button('Nonaktifkan').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nonaktifkan akun' }).click();
  await expect(page.getByText('Dinonaktifkan', { exact: true })).toBeVisible();
  await reader.goto('/');
  await expect(reader).toHaveURL(/\/login$/);
});

test('halaman dikunci ke situs sendiri lewat header keamanan', async () => {
  const headers = (await page.request.get('/admin')).headers();
  expect(headers['content-security-policy']).toContain("form-action 'self'");
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
});

test('tidak ada galat di console dan tidak ada permintaan ke situs lain', () => expect(problems).toEqual([]));
