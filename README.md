# Novel Saya

Website pribadi untuk membaca novel web. Bab diambil dari HangulPlanet, diterjemahkan ke Bahasa Indonesia oleh AI, lalu dibaca di browser. Hanya untuk satu orang, dan semua halaman ada di balik login.

- Rancangan: [`docs/superpowers/specs/2026-12-23-novel-reader-design.md`](docs/superpowers/specs/2026-12-23-novel-reader-design.md)
- Arah tampilan: [`DESIGN.md`](DESIGN.md)

## Cara kerja

1. Tempel tautan novel di halaman **Tambah**. Worker mengambil daftar bab gratisnya.
2. Buka satu bab. Bab itu dan 5 bab setelahnya diambil lalu diterjemahkan.
3. Selama terjemahan belum siap, teks Inggrisnya yang tampil.

Pengambilan dari HangulPlanet dibatasi satu permintaan per 5 detik, hanya bab gratis, dan mengikuti `robots.txt`. Kalau situsnya menolak, pengambilan berhenti dan muncul tombol **Coba lagi** di rak buku.

## Menjalankan di server

Satu container berisi web dan worker. Kalau salah satu mati, container ikut berhenti supaya dijalankan ulang.

| Variabel | Isi |
|---|---|
| `APP_ORIGIN` | alamat situs, contoh `https://novel.riezqidr.my.id` |
| `APP_SECRET` | minimal 32 karakter acak, buat dengan `openssl rand -hex 32` |
| `ADMIN_PASSWORD` | kata sandi login, minimal 8 karakter |
| `DATA_DIR` | sudah terisi `/data` di image |

- Pasang volume di `/data`. Database, backup harian, dan pengaturan ada di sana.
- Jalankan **satu container saja**. Saat memperbarui, hentikan yang lama dulu sebelum yang baru menyala. Di Dokploy, isi Update Config dengan `"Order": "stop-first"`, karena bawaannya kebalikannya.
- Situs harus dibuka lewat HTTPS, karena cookie login menolak HTTP biasa.
- Login dibatasi 5 kali salah per alamat dan 30 kali salah gabungan dalam 15 menit. Perangkat yang pernah masuk tidak terkena batas gabungan.
- Mengganti `ADMIN_PASSWORD` mengeluarkan semua perangkat. Mengganti `APP_SECRET` membuat API key harus diisi ulang.
- API key dan model AI diisi di halaman **Pengaturan**, bukan lewat variabel.

Backup harian ada di `/data/backups`. Untuk memulihkan: hentikan container, salin salah satu berkas backup menjadi `/data/novel.db`, hapus `novel.db-wal` dan `novel.db-shm`, lalu jalankan lagi.

## Mengembangkan

Node tidak perlu dipasang. Semua perintah berjalan di container lewat `./dev`.

```bash
./dev npm ci --ignore-scripts
./dev npm run check      # pemeriksaan tipe dan tes unit
./e2e                    # tes browser terhadap image produksi, sumber dan AI tiruan
docker compose -f compose.dev.yaml --profile e2e down
```

Tes tidak memakai internet dan tidak memuat teks novel asli.
