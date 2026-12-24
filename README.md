# Novel Reader

Platform baca novel dan komik di satu aplikasi. Ada akun pembaca, pustaka pribadi, halaman kelola untuk admin, impor dari HangulPlanet, dan terjemahan AI yang ditinjau manusia sebelum terbit. Semua halaman ada di balik login.

- Rancangan awal dan perluasannya: [`docs/superpowers/specs/2026-12-23-novel-reader-design.md`](docs/superpowers/specs/2026-12-23-novel-reader-design.md)
- Audit, pemetaan layar Stitch, data, dan hak cipta: [`docs/platform.md`](docs/platform.md)
- Arah tampilan: [`DESIGN.md`](DESIGN.md)

## Peran

| Peran | Bisa apa |
|---|---|
| Admin | semua hal pembaca, ditambah halaman **Kelola**: karya, bab, gambar, impor, terjemahan, genre, orang, sumber, pengguna, dan AI |
| Pembaca | membaca yang sudah terbit, menyimpan karya, menandai bab, melihat riwayat, mengatur tampilan, mengunduh datanya |

Akun admin pertama bernama `admin` dengan kata sandi dari `ADMIN_PASSWORD`. Pendaftaran pembaca di `/daftar` tertutup sampai admin membukanya di **Kelola > Pengguna**.

## Aturan izin

Isi karya (teks, gambar, terjemahan) hanya disimpan kalau status izin di data karya mengizinkannya. Status itu juga menentukan siapa yang bisa membacanya.

- Karya dari HangulPlanet masuk sebagai **metadata dan tautan ke situs asal** saja. Admin meninjaunya sebelum terbit.
- **Bacaan pribadi** untuk karya yang hanya dibaca admin. Terjemahannya langsung dipakai tanpa tinjauan. Pembaca lain hanya melihat metadata dan tautan ke situs asal. Status ini mengatur akses di situs ini, bukan pengganti izin dari pemegang hak.
- Untuk membuka isi karya ke pembaca, pilih berizin, milik sendiri, atau domain publik, lalu catat dasar izinnya. Setelah itu bab bisa diambil atau diunggah. Terjemahan perlu izin tersendiri, yaitu centang **Boleh diterjemahkan**.
- Kalau izin dicabut, isi karya langsung tidak bisa dibuka lagi, termasuk gambarnya.

Semua bab dari karya yang izinnya membolehkan diambil dan diterjemahkan otomatis di latar belakang:

- Mulai dari posisi baca di novel yang terakhir dibaca, lalu bab yang terlewat, lalu novel lain. Bab yang dibuka selalu didahulukan.
- Terjemahan mengikuti **Batas bab per hari** di **Kelola > AI**. Sepuluh persennya disisakan untuk bab yang dibuka.
- Daftar bab tiap novel diperiksa sekali sehari, jadi bab baru ikut diambil.
- Bab yang gagal atau terjemahannya ditolak tidak diulang sendiri. Kalau tiga bab gagal beruntun, novel itu dicoba lagi besok.
- Bisa dimatikan di **Kelola > AI**.

Pengambilan dari HangulPlanet dibatasi satu permintaan per 5 detik, hanya bab gratis, dan mengikuti `robots.txt`. Kalau situsnya menolak, pengambilan berhenti dan admin diberi tahu.

## Menambah isi

- **Impor tautan**: **Kelola > Impor**, tempel satu atau beberapa tautan HangulPlanet, tinjau hasilnya, lalu terbitkan. Centang **Bacaan pribadi** supaya isi babnya langsung diambil.
- **Naskah sendiri**: **Kelola > Karya > Tambah karya**, lalu unggah `.txt` atau `.md`. Nama berkas memuat nomor bab, misalnya `012 - Judul.txt`.
- **Komik**: unggah gambar, ZIP, atau CBZ. Halaman diurutkan menurut nama berkas dan bisa disusun ulang.
- **Terjemahan AI**: isi API key dan model di **Kelola > AI**. Hasilnya menunggu tinjauan di **Kelola > Terjemahan**.

## Menjalankan di server

Satu container berisi web dan worker. Kalau salah satu mati, container ikut berhenti supaya dijalankan ulang.

| Variabel | Isi |
|---|---|
| `APP_ORIGIN` | alamat situs, contoh `https://novel.riezqidr.my.id` |
| `APP_SECRET` | minimal 32 karakter acak, buat dengan `openssl rand -hex 32` |
| `ADMIN_PASSWORD` | kata sandi akun `admin`, minimal 8 karakter |
| `DATA_DIR` | sudah terisi `/data` di image |

- Pasang volume di `/data`. Database, gambar, dan backup ada di sana.
- Jalankan **satu container saja**. Saat memperbarui, hentikan yang lama dulu sebelum yang baru menyala. Di Dokploy, isi Update Config dengan `"Order": "stop-first"`, karena bawaannya kebalikannya.
- Situs harus dibuka lewat HTTPS, karena cookie login menolak HTTP biasa.
- Login dibatasi 5 kali salah per alamat dan 30 kali gabungan dalam 15 menit. Pendaftaran dibatasi 5 kali per alamat dalam satu jam.
- Mengganti `ADMIN_PASSWORD` mengeluarkan semua perangkat admin. Mengganti `APP_SECRET` membuat API key harus diisi ulang.

### Memperbarui dari versi tahap 1

Migrasi berjalan sendiri saat container menyala. Sebelum tabel diubah, database disalin utuh ke `/data/backups`. Novel, bab, terjemahan, istilah, dan posisi baca lama tetap ada dan menjadi milik akun `admin`. Izin semua novel lama berstatus **Belum diperiksa**: admin tetap bisa membaca bab dan terjemahan lamanya, sedangkan pembaca lain hanya melihat metadatanya sampai izin dicatat. Pengambilan bab yang masih antre dibatalkan.

### Backup

Backup database harian ada di `/data/backups`. Folder `/data/media` berisi gambar dan **tidak ikut** di backup itu, jadi salin sendiri, misalnya lewat backup volume di Dokploy.

Untuk memulihkan: hentikan container, salin salah satu berkas backup menjadi `/data/novel.db`, hapus `novel.db-wal` dan `novel.db-shm`, lalu jalankan lagi.

## Mengembangkan

Node tidak perlu dipasang. Semua perintah berjalan di container lewat `./dev`.

```bash
./dev npm ci --ignore-scripts
./dev npm run check                 # linter, pemeriksaan tipe, dan tes unit
./e2e                               # tes browser terhadap image produksi, sumber dan AI tiruan
PROYEK=kelola SKIP_BUILD=1 ./e2e    # satu proyek saja, memakai image yang sudah ada
./e2e --update-snapshots            # memperbarui gambar acuan setelah tampilan sengaja diubah
docker compose -f compose.dev.yaml --profile e2e down
```

Tes tidak memakai internet dan tidak memuat teks novel asli. Gambar acuan tampilan ada di `tests/e2e/gambar` dan dibuat di container Playwright, supaya hurufnya sama di semua komputer.
