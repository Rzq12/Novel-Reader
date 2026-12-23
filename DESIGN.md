# Novel Reader: arah desain

Sumber utama: rancangan Stitch pilihan pemilik (`stitch_novel_reader_ui_ux_redesign`, 2026-12-23), gaya **editorial fantasi**. Dokumen ini mencatat token dan aturan yang dipakai di kode. Pemetaan layar dan penyesuaiannya ada di [`docs/platform.md`](docs/platform.md).

**Design Read:** aplikasi baca novel dan komik untuk membaca lama, bergaya majalah fiksi.

**Dial: ENERGY 2 / RHYTHM 2 / MOTION 1**

## Ciri khas

Nomor bab besar berhuruf sempit dengan warna karyanya. Muncul di Pustaka, halaman karya, dan pembuka tiap bab. Isinya nyata: nomor itu memberi tahu posisi baca.

## Warna

Nilainya harus sama di `src/app/globals.css` dan `src/lib/theme.ts`. Tes `theme.test.ts` memeriksa kesamaannya dan menghitung kontras semua pasangan teks dan latar, minimal 4,5:1.

| Token | Terang | Gelap | Dipakai untuk |
|---|---|---|---|
| `--bg` | `#F3F5F2` | `#12171A` | latar |
| `--surface` | `#E6EAE4` | `#1D2428` | sidebar, sampul yang belum dimuat |
| `--elevated` | `#FAFBF9` | `#242D32` | kartu, input, tombol kedua |
| `--soft` | `#DCE9E0` | `#1C3B28` | lencana dan pilihan aktif |
| `--ink` | `#1A201D` | `#D6DCD8` | teks |
| `--muted` | `#55605A` | `#98A39D` | teks sekunder |
| `--outline`, `--line` | `#C5CDC3`, `#D8DFD6` | `#323C42`, `#262F34` | tepi dan pemisah |

Warna karya (`--hue`), satu per karya:

| Nama | Terang | Gelap |
|---|---|---|
| lumut (juga warna utama aplikasi) | `#2A6240` | `#7EB88F` |
| bata (juga warna galat dan hapus) | `#9A3526` | `#F0A08E` |
| tembaga | `#7E500C` | `#E0B263` |
| nila | `#34468F` | `#A8B7F2` |
| laut | `#0C5F69` | `#7CCAD3` |
| plum | `#752B59` | `#E6A5CA` |

- Halaman karya dan halaman baca hanya memakai satu warna karya. Daftar boleh menampilkan beberapa, karena warna itu penandanya.
- Teks bacaan selalu `--ink`. Pembaca bisa mematikan warna karya di Pengaturan.
- Galat disampaikan dengan kata, bukan warna saja.

## Huruf

- **Sofia Sans Extra Condensed** untuk judul dan nomor bab.
- **Sofia Sans** untuk tombol, label, dan navigasi.
- **Literata** untuk teks bacaan dan sinopsis.
- Ukuran mengikuti skala Stitch dan ditulis sebagai token (`text-display-lg`, `text-headline-md`, `text-body`, dan seterusnya).
- Bacaan awal 19px dan bisa diatur, begitu juga jarak baris, lebar kolom, dan jenis hurufnya.

## Bentuk dan susunan

- Radius 4px untuk tombol, input, kartu, dan sampul. Tanpa bayangan, gradien, blur, atau glow. Pemisah memakai garis tipis dan jarak.
- Skala jarak kelipatan 4px, sesuai Stitch.
- **Desktop (1024px ke atas):** sidebar 240px, isi maksimal 1152px, lebih sempit untuk halaman yang sederhana. **Tablet dan ponsel:** kepala halaman dan navigasi bawah. Halaman baca tidak memakai keduanya.
- Tinggi kontrol mengikuti Stitch untuk mouse, dan minimal 44px untuk layar sentuh (`@media (pointer: coarse)`).
- Sampul berasio 2:3. Halaman komik selalu memakai rasio aslinya.
- Ikon adalah SVG di dalam aplikasi. Tombol yang hanya berisi ikon punya nama untuk pembaca layar.
- Gerak hanya pada hover, fokus, dan panel yang terbuka. Semuanya mati kalau perangkat meminta gerak dikurangi.

## Kata-kata

- Bahasa Indonesia sehari-hari. Tombol menyebut tindakannya: "Lanjut membaca", "Simpan ke Pustaka", "Setujui dan terbitkan".
- Pesan galat menyebut apa yang gagal dan langkah berikutnya.
- Tanpa tanda pisah panjang dan tanpa emoji.
- Data yang tidak ada ditulis "Tidak dicantumkan sumber" atau tidak ditampilkan. Tidak ada isi karangan.
