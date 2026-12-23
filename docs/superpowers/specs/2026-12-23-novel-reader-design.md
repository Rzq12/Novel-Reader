# Novel Reader: desain

Tanggal: 2026-12-23
Status: disetujui pemilik, 2026-12-23

Tanda **[usulan]** berarti pilihan saya (Claude), belum pernah ditanyakan ke pemilik. Yang tanpa tanda sudah disetujui dalam percakapan, atau merupakan fakta yang sudah dicek.

## 1. Tujuan

Pemilik membaca web novel berbahasa Inggris. Sekarang tiap bab harus disalin ke aplikasi AI untuk diterjemahkan, lalu dibaca di sana. Situs ini menghapus langkah itu: buka bab, langsung baca dalam Bahasa Indonesia.

**Berhasil kalau:**
- Pemilik bisa membaca bab demi bab tanpa membuka aplikasi AI.
- Bab berikutnya biasanya sudah diterjemahkan sebelum dibuka.
- Nama tokoh dan istilah tetap sama dari bab ke bab.

**Tidak dikerjakan di versi ini:** pembaca lain, pendaftaran akun, SEO, komentar, aplikasi HP native, baca offline, scraping otomatis selain HangulPlanet.

**Dianggap gagal kalau:**
- Isi novel bisa dibaca orang tanpa login.
- Terjemahan meringkas, menyensor, atau menghilangkan paragraf tanpa diketahui.
- Kuota AI habis karena salah klik.
- Situs sumber dibebani, atau pembatasannya diakali.

## 2. Batasan

- Server: 2 CPU, RAM 7,5 GB (sekitar 5 GB tersedia), swap hampir penuh, dipakai bersama banyak layanan lain. Aplikasi harus ringan.
- Node tidak terpasang di server. Build dan jalannya di dalam Docker.
- Deploy lewat Dokploy di `novel.riezqidr.my.id`. DNS sudah mengarah lewat Cloudflare.
- AI: API yang OpenAI-compatible. Awalnya `https://9router.riezqidr.my.id/v1`.

## 3. Pendekatan

### Teknologi

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| Laravel + SQLite | Login, antrean, dan jadwal sudah tersedia | Halaman baca interaktif butuh kerja tambahan |
| Go + SQLite | Paling ringan | Paling banyak dibuat sendiri |
| **Next.js (dipilih pemilik)** | Tampilan paling fleksibel, satu bahasa untuk semua | Antrean dan jadwal harus dibuat sendiri, lebih berat |

**[usulan]** Database memakai SQLite, bukan Postgres seperti yang tertulis di pilihan awal. Penggunanya satu orang, SQLite tidak menambah container, dan backup-nya cukup satu file.

**[usulan]** Satu container berisi dua proses: `web` (Next.js) dan `worker` (scraping, terjemahan, jadwal). Kalau salah satu mati, container berhenti dan dinyalakan ulang oleh Docker.

### Memasukkan bab dari situs seperti Sakuraze

| Pilihan | Hasil |
|---|---|
| Browser otomatis di server | Ditolak: berat, dan `robots.txt` Sakuraze menolak WebToEpub serta banyak bot AI |
| **Tombol di browser pemilik (dipilih)** | Satu klik per bab, bisa dipakai di banyak situs |
| Salin-tempel manual | Tetap ada sebagai cadangan |

## 4. Halaman

### Rak buku (halaman utama)

```
Novel Saya                        [+ Tambah] [⚙]
------------------------------------------------
I Picked Up a Grimoire...        ● 2 bab baru
Bab 12 dari 143     HangulPlanet     [Lanjut]
------------------------------------------------
A Hotelier's Guide...
Bab 3 dari 5        Kiriman          [Lanjut]
```

### Halaman novel

Judul, sinopsis, daftar bab dengan status (belum diambil / antre / diterjemahkan / gagal), tombol "Terjemahkan bab X sampai Y", saklar "Ikuti bab baru", dan tautan ke daftar istilah.

### Halaman baca

```
←  Bab 12: ...                     [Aa] [EN] [⋮]

   Paragraf terjemahan ...

   Paragraf terjemahan ...

[‹ Bab 11]                         [Bab 13 ›]
```

- Tampilan HP diutamakan. `Aa` mengatur ukuran huruf, jarak baris, dan mode gelap.
- `EN` menampilkan teks asli pada posisi paragraf yang sama.
- `⋮` berisi "Terjemahkan ulang" dan "Daftar istilah".
- Posisi baca disimpan di server per paragraf, sehingga berlaku di HP dan laptop.
- **[usulan]** Kalau bab belum diterjemahkan, teks Inggrisnya langsung tampil. Setelah selesai muncul tombol "Terjemahan siap, tampilkan", supaya teks tidak berganti saat sedang dibaca.

### Tambah novel

1. **Tautan HangulPlanet:** data novel dan daftar bab diambil otomatis.
2. **Tempel teks:** satu bab, isi nomor dan judul.
3. **Upload TXT/EPUB:** dipecah per bab, lalu ditampilkan untuk diperiksa sebelum disimpan. **[usulan]** Maksimal 20 MB.

### Pengaturan

Base URL, API key, model utama, model cadangan, batas harian (awal: 100 bab), jumlah bab di depan (awal: 5), petunjuk gaya terjemahan, tombol browser, dan **uji model**: satu bab diterjemahkan oleh maksimal tiga model lalu ditampilkan berdampingan untuk memilih model awal.

## 5. Cara kerja

### Kapan bab diterjemahkan

1. Pemilik membuka bab N.
2. Bab N masuk antrean paling depan, lalu bab N+1 sampai N+5. Yang sudah selesai dilewati. Bab yang hanya disiapkan dari posisi sebelumnya dan belum dikerjakan dibatalkan, supaya melihat-lihat tidak menghabiskan kuota.
3. Worker mengambil teks kalau belum ada, lalu menerjemahkan.

Terjemahan dikerjakan satu per satu, berurutan per novel, supaya daftar istilah dari bab sebelumnya bisa dipakai.

**[usulan]** Bab yang dikirim lewat tombol browser langsung diterjemahkan, karena pemilik memang memilihnya satu per satu.

### Terjemahan satu bab

Yang dikirim ke AI:
- Petunjuk gaya: Bahasa Indonesia luwes, dialog "aku/kamu" menyesuaikan hubungan tokoh, nama jurus tetap Inggris, sapaan Korea tetap (hyung, noona), tidak disensor, tidak diringkas.
- Istilah dari daftar yang muncul di bab ini, termasuk catatan tokoh (gender, cara bicara).
- **[usulan]** Beberapa paragraf terakhir dari terjemahan bab sebelumnya, untuk menjaga nada.
- Paragraf bernomor `[1]`, `[2]`, dan seterusnya.

Yang diminta kembali: paragraf dengan nomor yang sama, diikuti bagian istilah baru.

**Pemeriksaan hasil:** semua nomor harus ada dan tidak kosong. Kalau ada yang hilang, hasil dianggap gagal. Dengan begitu penolakan, ringkasan, atau jawaban terpotong ikut tertangkap. Kalau hanya bagian istilahnya yang rusak, terjemahan tetap disimpan.

**[usulan]** Bab di atas 4.000 kata dipecah pada batas paragraf. Bab contoh sekitar 2.400 kata (164 paragraf), jadi umumnya cukup satu permintaan.

### Kalau gagal

1. Model utama dicoba, lalu diulang dua kali.
2. Pindah ke model cadangan. **[usulan]** Aturan ulangnya sama.
3. Kalau tetap gagal, teks Inggris tampil dengan tanda "belum diterjemahkan" dan tombol coba lagi.

**[diubah setelah tinjauan kode]** Gangguan koneksi atau pembatasan dari server AI (429, 5xx) di model utama diulang dua kali dengan jeda pendek, lalu pindah ke model cadangan. Kalau model terakhir juga terganggu, antrean berhenti sebentar lalu lanjut, dengan jeda yang makin panjang (paling lama 30 menit). Setelah enam kali, bab itu ditandai gagal supaya bab lain tetap jalan. Aturan enam kali ini juga berlaku untuk pengambilan dari HangulPlanet.

### Batas harian

Maksimal 100 bab per hari, bisa diubah. **[usulan]** Dihitung per bab, bukan per percobaan ulang, dan direset pukul 00.00 WIB. Terjemahan ulang dan uji model ikut dihitung. Saat batas tercapai, bab tetap bisa dibaca dalam Inggris dan antrean lanjut besok.

### Daftar istilah

- Per novel: istilah asli, terjemahan, jenis (tokoh/tempat/jurus/lainnya), catatan.
- AI menambah istilah baru dari tiap bab.
- Istilah yang dikoreksi pemilik terkunci dan tidak bisa ditimpa AI.
- Koreksi berlaku untuk bab berikutnya. Untuk bab lama, tersedia tombol "terjemahkan ulang N bab yang memuat istilah ini".
- **[usulan]** Terjemahan lama baru diganti setelah yang baru berhasil.

## 6. Sumber novel

### HangulPlanet (otomatis)

Sudah dicek 2026-12-23:
- Isi bab ada di HTML, dalam `article[data-reader-article] .reader-prose`, berupa `<p>` dan `<strong>`.
- Data novel tersedia sebagai JSON-LD. Daftar bab dibagi per halaman dengan `?cpage=N`.
- Alamat bab: `/novel/<slug>/chapter-<N>`.
- `robots.txt` membolehkan halaman novel dan melarang `/api`, `/admin`, `/profile`, `/library`, `/patreon`.

Aturan pengambilan:
- Hanya bab gratis. Bab premium tidak diambil.
- Bab diambil saat dibutuhkan, bukan seluruh novel sekaligus.
- **[usulan]** Satu permintaan pada satu waktu, jeda minimal 5 detik, dengan nama bot yang jujur dan tanpa data pribadi.
- **[usulan]** `robots.txt` dibaca ulang tiap hari dan dipatuhi.
- **[usulan]** Kalau situs menolak (403, 429, CAPTCHA), pengambilan berhenti dan pemilik diberi tahu. Tidak ada upaya mengakali.

Bab baru dicek sekali sehari untuk novel yang diikuti. Bab baru diberi tanda, dan baru diterjemahkan kalau masuk jangkauan 5 bab di depan.

### Tombol "Kirim ke Novel Saya" (Sakuraze dan situs lain)

Berupa bookmarklet:
1. Pemilik membuka bab seperti biasa lalu mengklik tombol.
2. Teks yang diblok akan dipakai. Kalau tidak ada, tombol mencari blok paragraf terbesar di halaman.
3. Jendela `novel.riezqidr.my.id/kirim` terbuka dan menerima teksnya lewat `postMessage`.
4. Bab pertama dari sebuah novel: pilih atau buat novel, periksa nomor bab, simpan. Bab berikutnya dari novel yang sama tersimpan otomatis dan bisa dibatalkan.

Simpan otomatis hanya berlaku untuk alamat asal yang sudah pernah disetujui pemilik, supaya situs lain tidak bisa memasukkan isi sembarangan.

Server tidak pernah mengakses Sakuraze.

**Keterbatasan:** bookmarklet kurang praktis di HP, dan sebagian situs bisa memblokirnya. Cadangannya adalah formulir tempel teks.

## 7. Data

| Tabel | Isi utama |
|---|---|
| `novels` | judul, sinopsis, jenis sumber, alamat sumber, diikuti, terakhir dicek |
| `chapters` | novel, nomor, judul asli dan terjemahan, alamat, status, paragraf asli, paragraf terjemahan, model |
| `glossary_terms` | novel, asli, terjemahan, jenis, catatan, terkunci |
| `reading_progress` | novel, bab, nomor paragraf, waktu |
| `jobs` | jenis, sasaran, prioritas, status, jumlah percobaan, dijalankan setelah, pesan galat |
| `daily_usage` | tanggal, jumlah bab |
| `settings` | pengaturan, API key terenkripsi |
| `clip_sources` | novel, alamat asal yang disetujui |

Nomor bab unik per novel. Pekerjaan yang sama tidak boleh antre dua kali. Pekerjaan yang macet karena worker mati diambil ulang saat worker menyala.

Paragraf disimpan sebagai teks dengan tanda tebal/miring saja. HTML dari sumber atau AI tidak pernah ditampilkan langsung.

## 8. Keamanan

- Satu akun. Semua halaman dan API wajib login, kecuali halaman login dan pemeriksaan kesehatan.
- **[usulan]** Kata sandi awal diisi lewat environment di Dokploy dan disimpan sebagai hash. Percobaan login dibatasi 5 kali per alamat dan 30 kali gabungan dalam 15 menit. Batas gabungan tidak berlaku untuk perangkat yang pernah berhasil masuk, supaya orang lain tidak bisa mengunci pemilik.
- Cookie sesi `HttpOnly`, `Secure`, `SameSite=Lax`.
- API key dienkripsi dengan kunci dari environment, dan tidak pernah ditampilkan lagi setelah disimpan.
- Server hanya mengambil alamat `https://hangulplanet.com/novel/...`, termasuk setelah redirect.
- Upload EPUB: ukuran hasil ekstraksi dibatasi dan path di dalam arsip tidak dipercaya.
- Semua halaman diberi `noindex`.

## 9. Backup

**[usulan]** Salinan database dibuat tiap malam di volume yang sama, disimpan 7 hari. Backup server ke Google Drive belum aktif, jadi untuk sementara salinannya hanya ada di server ini.

## 10. Pengujian

- Parser HangulPlanet: HTML contoh buatan sendiri dengan struktur yang sama, bukan teks novel asli.
- Pemeriksa hasil terjemahan: nomor hilang, jawaban kosong, penolakan, bagian istilah rusak.
- Antrean: urutan, pekerjaan ganda, batas harian, pindah model, pekerjaan macet.
- Semua tes memakai server AI tiruan, sehingga tidak memakan kuota.
- Tes browser ukuran HP: login, tambah novel, baca, lihat teks asli, lanjut dari posisi terakhir.
- Pemeriksaan akhir dengan satu bab asli dan 9router.

## 11. Urutan pengerjaan

1. **Inti:** login, tambah tautan HangulPlanet, terjemahan mengikuti bacaan, halaman baca, pengaturan, uji model, deploy.
2. **Sumber lain:** tombol browser, tempel teks, upload TXT/EPUB.
3. **Kenyamanan:** halaman daftar istilah dan terjemahan ulang, cek bab baru harian, terjemahkan rentang bab.

Setelah tahap 1, situsnya sudah bisa dipakai membaca. Daftar istilah otomatis sudah bekerja sejak tahap 1, dan halaman untuk mengoreksinya menyusul di tahap 3.

## 12. Risiko

- **Tampilan HangulPlanet berubah:** pengambilan bab gagal sampai parser diperbaiki. Bab yang sudah tersimpan tetap bisa dibaca.
- **HangulPlanet menolak nama bot yang jujur:** pengecekan awal memakai identitas browser biasa, jadi ini belum diuji. Kalau ditolak, novelnya dipindah ke tombol browser.
- **9router mati atau kuotanya habis:** bab baru tampil dalam Inggris sampai layanan pulih.
- **Ketentuan Sakuraze belum dibaca:** pemilik perlu memeriksanya di `/terms-of-use`.

## 13. Diserahkan ke pembuat

Library komponen dan ORM, warna dan font, bentuk persis prompt, struktur folder, dan detail animasi.

## 14. Perluasan menjadi platform (2026-12-23)

Permintaan pemilik setelah tahap 1: tampilan Stitch, novel dan komik, akun pembaca, halaman kelola, serta terjemahan yang ditinjau. Rinciannya ada di [`docs/platform.md`](../../platform.md). Bagian ini mencatat hal di atas yang berubah.

| Bagian | Dulu | Sekarang |
|---|---|---|
| 1, 2 | satu orang | admin dan pembaca, dengan pendaftaran yang bisa ditutup |
| 4 | rak buku, novel, baca, tambah, pengaturan | 28 halaman menurut rancangan Stitch |
| 5 | bab diterjemahkan saat pemilik membukanya | sama, tetapi hanya untuk admin, hanya untuk karya yang izinnya tercatat, dan menunggu tinjauan sebelum terlihat pembaca |
| 6 | HangulPlanet mengambil teks bab | hanya metadata dan tautan, sampai admin mencatat izin |
| 6 | tombol browser untuk Sakuraze (tahap 2) | tidak dibuat; Sakuraze tetap tidak pernah diakses |
| 7 | 8 tabel | ditambah 17 tabel lewat migrasi `0001_platform` |
| 9 | backup database | sama; folder gambar perlu dicadangkan sendiri |
