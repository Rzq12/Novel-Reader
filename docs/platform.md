# Platform novel dan komik: catatan perluasan

Tanggal: 2026-12-23. Dokumen ini menjelaskan keadaan awal aplikasi, bagaimana rancangan Stitch diterapkan, susunan data, dan aturan hak cipta yang dipakai.

## 1. Audit keadaan awal

| Bagian | Sebelum | Sesudah |
|---|---|---|
| Kerangka | Next.js 16 (app router), React 19, Tailwind 4, SQLite dengan Drizzle, satu worker | sama, tidak ada kerangka baru |
| Pengguna | satu orang, satu kata sandi | akun admin dan pembaca, daftar, profil, nonaktifkan |
| Isi | novel dari HangulPlanet | novel dan komik, dari impor metadata, naskah, atau unggahan gambar |
| Halaman | rak, novel, baca, tambah, pengaturan, uji model | 28 halaman, lihat pemetaan di bawah |
| Terjemahan | langsung tampil setelah AI selesai | disimpan per versi, ditinjau, lalu terbit |
| Gambar | tidak ada | tersimpan sendiri, lima ukuran, akses mengikuti izin karya |
| Hak cipta | tidak dicatat | wajib dicatat sebelum isi disimpan atau ditampilkan |
| Yang dipertahankan | | antrean, batas harian, daftar istilah, uji model, posisi baca, jeda dan `robots.txt`, backup harian |

Alamat lama `/tambah` dan `/pengaturan/uji` tetap berfungsi dan mengarah ke halaman barunya.

## 2. Pemetaan layar Stitch

Sumber: folder `stitch_novel_reader_ui_ux_redesign`. Semua layar diterapkan, terang dan gelap.

| Layar Stitch | Halaman | Tindakan |
|---|---|---|
| `home_personal_library` | `/` | menggantikan rak lama |
| `home_personal_library_mobile` | `/` di ponsel | susunan sendiri: sampul kiri, tombol selebar layar, navigasi bawah |
| `explore_discover` | `/jelajah` | baru |
| `search_results` | `/cari` | baru, dengan saringan jenis dan genre, serta pilihan urutan |
| `bookmarks` | `/penanda` | baru: penanda bab dan karya tersimpan |
| `reading_history` | `/riwayat` | baru, dikelompokkan per hari |
| `application_settings` | `/pengaturan` | menggantikan pengaturan lama; bagian AI pindah ke Kelola |
| `reading_settings` | `/pengaturan/bacaan` dan panel di halaman baca | baru, satu panel dipakai di dua tempat |
| `novel_detail` | `/novel/[id]` dan `/komik/[id]` | menggantikan halaman novel lama |
| `chapter_list` | `/novel/[id]/bab` dan `/komik/[id]/bab` | baru, dipisah dari halaman karya |
| `reading_interface_light`, `_dark`, `_mobile` | `/novel/[id]/bab/[nomor]` | menggantikan halaman baca lama |
| tidak ada di Stitch | `/komik/[id]/bab/[nomor]` | dibuat memakai bilah dan kaki halaman baca yang sama |
| tidak ada di Stitch | `/login`, `/daftar` | dibuat dari komponen yang sama |
| tidak ada di Stitch | `/admin/...` (16 halaman) | dibuat dari komponen yang sama |

### Penyesuaian teknis

| Di Stitch | Di aplikasi | Alasan |
|---|---|---|
| Tombol setinggi 32 sampai 40px di semua layar | sama untuk mouse, minimal 44px untuk layar sentuh | tombol kecil sulit dikenai jari |
| Teks antarmuka berbahasa Inggris | Bahasa Indonesia | bahasa aplikasi |
| Ikon dari Material Symbols lewat internet | SVG ikon yang sama di dalam aplikasi | tidak ada permintaan ke pihak ketiga |
| Huruf dari Google Fonts | huruf yang sama, dilayani sendiri | alasan yang sama |
| Sampul contoh | enam sampul Stitch menjadi sampul bawaan per warna karya | dipakai kalau karya belum punya sampul sendiri |
| Tombol contoh yang tidak punya fungsi | tidak dibuat | setiap tombol harus bekerja |
| Warna mode gelap | nilai Stitch, beberapa sedikit dinaikkan | kontras teks minimal 4,5:1, dihitung di `theme.test.ts` |
| Angka dan nama contoh | data dari database, atau tidak ditampilkan | tidak ada informasi karangan |

## 3. Data

Migrasi `0001_platform.sql` menambah 17 tabel. Tabel lama disusun ulang untuk menambah kolom dan relasi, dan isinya disalin. `migration.test.ts` membuktikannya dengan database versi lama yang terisi.

| Kelompok | Tabel |
|---|---|
| Pengguna | `users`, `sessions`, `login_attempts`, `user_preferences` |
| Karya | `novels` (novel dan komik, dibedakan kolom `kind`), `chapters`, `chapter_pages`, `images` |
| Klasifikasi | `genres`, `tags`, `people` (penulis, ilustrator, penerbit), dan tabel penghubungnya |
| Aktivitas | `novel_bookmarks`, `chapter_bookmarks`, `reading_history`, `reading_progress` |
| Terjemahan | `translations` (per versi: penyedia, model, hasil pemeriksaan, status tinjauan, waktu), `glossary_terms` |
| Impor | `content_sources`, `import_jobs`, `import_logs` |
| Lainnya | `jobs`, `daily_usage`, `settings`, tabel uji model |

Novel dan komik memakai satu tabel karena penanda, riwayat, genre, impor, dan izinnya sama persis. Karya dihapus secara lunak dan bisa dipulihkan.

## 4. Hak cipta dan sumber

Pemeriksaan HangulPlanet pada 2026-12-23: tidak ditemukan API publik, lisensi terbuka, atau izin tertulis untuk menyalin isinya. Bisa dibaca publik tidak sama dengan bebas disalin. Karena itu:

1. Impor hanya menyimpan metadata (judul, penulis, sinopsis, genre, daftar bab) dan tautan ke situs asal.
2. Sampul dari sumber tidak disalin.
3. Teks bab baru diambil setelah admin menetapkan status izinnya. Untuk karya yang dibuka ke pembaca, terjemahan perlu izin tersendiri.
4. Permintaan memakai nama bot yang jujur, satu per satu, berjeda minimal 5 detik, dan patuh pada `robots.txt`. Kalau ditolak, pengambilan berhenti. Tidak ada upaya melewati perlindungan.
5. Setiap gambar menyimpan asal berkas, pengunggah, dan lisensinya.

Pilihan izin di data karya:

| Status | Isi disimpan dan diterjemahkan | Dibaca pembaca lain | Catatan dasar izin |
| --- | --- | --- | --- |
| Belum diperiksa, tautan saja | tidak | tidak | tidak perlu |
| Bacaan pribadi | ya | tidak | tidak wajib |
| Berizin, milik sendiri, domain publik | ya, terjemahan perlu dicentang | ya | wajib |

Terjemahan bacaan pribadi langsung dipakai tanpa tinjauan, karena hanya admin yang membacanya. Kalau statusnya nanti diubah supaya terbuka bagi pembaca, terjemahan yang belum disetujui tetap harus ditinjau dulu. Bacaan pribadi hanya mengatur akses di situs ini. HangulPlanet sendiri belum memberi izin tertulis.

## 5. Alur terjemahan

Teks asli → pembersihan → terjemahan per potongan → pemeriksaan → tinjauan manusia → terbit.

Saat antrean kosong, worker menambah satu pekerjaan berikutnya sendiri (`src/lib/jobs/backlog.ts`) sampai semua bab yang diizinkan selesai. Urutannya mengikuti posisi baca, dan hanya satu yang ditambahkan tiap kali supaya bab yang dibuka tidak tertahan.

Pemeriksaan menolak hasil yang paragrafnya kurang, berlebih, atau berulang, yang terlalu ringkas, dan yang masih berbahasa asal. Hasil yang tidak lengkap tidak bisa disetujui. Pembaca hanya melihat versi yang sudah terbit. Kalau belum ada, yang tampil teks aslinya.

## 6. Keamanan

- Kata sandi disimpan dengan scrypt. Cookie sesi memakai awalan `__Host-`, `HttpOnly`, dan `SameSite`.
- Setiap halaman, route, dan action memeriksa sesi sendiri, dan yang di bawah `/admin` memeriksa peran. `guard.test.ts` gagal kalau ada pintu masuk baru yang lupa.
- Content-Security-Policy membatasi skrip, gambar, permintaan, dan tujuan formulir ke situs ini saja. Skrip sisipan masih diizinkan karena Next.js membutuhkannya.
- Permintaan perubahan dari situs lain ditolak. Login dan pendaftaran dibatasi jumlahnya.
- Gambar dibaca ulang dan ditulis ulang oleh sharp, jadi metadata dan muatan tersembunyi hilang. SVG dan berkas yang bukan gambar ditolak. Nama berkas dari pengguna tidak dipakai sebagai lokasi simpan.
- ZIP dibuka di browser admin, bukan di server, jadi ZIP berbahaya tidak menyentuh server.
- Semua kueri memakai parameter. Tidak ada `dangerouslySetInnerHTML`.
- API key AI disimpan terenkripsi dan tidak pernah dikirim ke browser.
