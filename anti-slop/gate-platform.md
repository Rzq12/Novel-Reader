# Delivery Gate platform novel dan komik

Tanggal: 2026-12-23. Mode antislop: during. Arah: `DESIGN.md`, dari rancangan Stitch pilihan pemilik.

**Design Read:** aplikasi baca novel dan komik untuk membaca lama, bergaya majalah fiksi. **Dial: ENERGY 2 / RHYTHM 2 / MOTION 1.**

Bukti "e2e" berarti `./e2e`: tes browser terhadap aplikasi dari image produksi, dengan sumber novel dan AI tiruan, di 390x844 (sentuhan) dan 1280x800 (mouse atau keyboard).

## Blok 1: Hard Gate

| Aturan | Status | Bukti |
|---|---|---|
| R-02 tanda pisah panjang | PASS | pencarian di `src`, `README.md`, `DESIGN.md`, `docs/platform.md`: 0 hasil |
| R-03 ponsel | PASS | e2e memeriksa lebar gulir di setiap layar, dan tinggi kontrol minimal 44px untuk sentuhan |
| R-17, R-36 angka dan klaim | PASS | semua angka dihitung dari database; data yang tidak ada tidak diisi karangan |
| R-18 testimoni | PASS | tidak ada |
| R-23 aset | PASS | sampul bawaan dari rancangan Stitch; ikon SVG di dalam aplikasi |
| R-24 navigasi | PASS | semua menu dibuka di e2e; tidak ada tautan kosong |
| R-25 kontras | PASS | `theme.test.ts` menghitung semua pasangan warna di dua mode, minimal 4,5:1 |
| R-26 kontrol | PASS | tombol contoh di Stitch yang tidak punya fungsi tidak dibuat |
| R-27 keadaan | PASS | `states.spec.ts`: kosong, memuat, gagal, terkunci, dan batas harian |
| R-32 keyboard | PASS | proyek `laptop` menjalankan alur baca dengan keyboard saja |
| R-34 tema | PASS | setiap layar dipotret di mode terang dan gelap; 51 gambar acuan dibandingkan otomatis |
| R-35 dijalankan | PASS | lihat hasil di bawah |
| R-37 arah | PASS | gaya dari pemilik; penyesuaiannya dicatat di `docs/platform.md` |
| R-38 isi nyata | PASS | contoh di gambar acuan hanya ada di database tes |
| R-39 semantik | PASS | tombol dan tautan asli, label terlihat, tanpa id ganda, `lang` per teks |
| R-40 performa | PASS | gambar dalam lima ukuran, dimuat saat mendekati layar dan dilepas lagi; daftar dibagi per halaman; angka Core Web Vitals tidak diukur |

## Blok 2 dan 3

| Aturan | Status | Bukti |
|---|---|---|
| Tanpa gradien, pola, blur, bayangan, glow | PASS | tidak ada di `globals.css` |
| R-04 ikon | PASS | ikon mengikuti Stitch, dan yang tanpa teks punya nama |
| R-06 huruf | PASS | tiga keluarga huruf Stitch, alasannya di `DESIGN.md` |
| R-14 kartu | PASS | hanya di tempat Stitch memakainya; daftar lain memakai garis |
| Satu fokus per layar | YA | kartu lanjut baca, sorotan, atau judul karya; satu tombol utama |
| Ciri khas | YA | nomor bab besar berwarna karyanya |

## Bug yang ditemukan lewat tes dan sudah diperbaiki

| Bug | Akibat | Penjaga |
|---|---|---|
| Subquery membandingkan kolom `id` tabel yang salah | posisi baca komik selalu ditolak server | `works.test.ts`, `gallery.spec.ts` |
| Tiga halaman Kelola memakai id yang sama dengan sasaran "Lewati ke isi" | pembaca layar menyebut nama bagian yang salah | pemeriksaan id ganda di `checks.ts` |
| Tautan bab di tinjauan impor hanya setinggi 19px | sulit dikenai jari | pemeriksaan 44px di `checks.ts` |
| Gambar kecil ditulis "0 MB" | angka menyesatkan | diperbaiki, ditulis dalam KB |
| Berkas pengaturan tes ikut ke image | image produksi gagal dibangun | `./e2e` membangun image itu setiap kali |

## Belum bisa dibuktikan di sini

- Terjemahan dengan AI sungguhan dan pengambilan dari HangulPlanet sungguhan. Tes memakai tiruan supaya tidak menyentuh situs luar.
- Safari dan Firefox. Tes berjalan di Chromium.
- "Muat ulang" di halaman galat server hanya diperiksa dari kode.
