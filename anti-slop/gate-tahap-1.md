# Delivery Gate tahap 1

> Catatan untuk versi satu pengguna sebelum perluasan. Keadaan terbaru ada di [`gate-platform.md`](gate-platform.md).

Tanggal: 2026-12-23. Mode antislop: during. Arah: `DESIGN.md`.

**Design Read:** aplikasi baca pribadi untuk satu orang yang membaca lama di HP, bergaya majalah fiksi. **Dial: ENERGY 2 / RHYTHM 2 / MOTION 1.**

Bukti "e2e" berarti `./e2e`: tes browser terhadap aplikasi dari image produksi, dengan sumber novel dan AI tiruan, di 390x844 (sentuhan) dan 1280x800 (keyboard saja).

## Blok 1: Hard Gate

| Aturan | Status | Bukti |
|---|---|---|
| R-02 tanda pisah panjang | PASS | pencarian di `src`, `README.md`, `DESIGN.md`: 0 hasil |
| R-03 ponsel | PASS | e2e memeriksa lebar gulir dan tinggi kontrol minimal 44px di setiap layar yang dipotret |
| R-17 angka | PASS | semua angka dari database: nomor bab, jumlah bab, kuota |
| R-18 testimoni | PASS | tidak ada |
| R-23 aset | PASS | tidak ada logo, avatar, atau gambar; nama aplikasi berupa teks |
| R-24 navigasi | PASS | hanya Novel Saya, Tambah, Pengaturan; ketiganya dibuka di e2e |
| R-25 kontras | PASS | `theme.test.ts` menghitung semua pasangan warna di dua mode, terendah 5,4:1 |
| R-26 kontrol | PASS | lihat daftar klik di bawah |
| R-27 keadaan | PASS | kosong, memuat, dan gagal ada di rak, novel, bab, pengaturan, dan perbandingan |
| R-28 FAQ | PASS | tidak ada |
| R-32 keyboard | PASS | proyek `laptop` menjalankan seluruh alur dengan Tab, Enter, Spasi, panah, dan Escape |
| R-33 tambalan skrip | PASS | tidak ada skrip yang mengubah sumber atau CSS saat build |
| R-34 tema | PASS | setiap layar dipotret dan diperiksa di mode terang dan gelap |
| R-35 dijalankan | PASS | lihat hasil dan daftar klik di bawah |
| R-36 klaim | PASS | tidak ada |
| R-37 arah | PASS | gaya dipilih pemilik, dicatat di `DESIGN.md` |
| R-38 isi nyata | PASS | halaman hanya menampilkan data pemilik |
| R-39 semantik | PASS | tombol dan tautan asli, label terlihat, kursor diperiksa e2e, `lang` Indonesia dan Inggris per teks |
| R-40 performa | PASS | tanpa gambar dan tanpa skrip pihak ketiga; angka performa tidak diukur |

## Blok 2: Purpose-Gate

| Aturan | Status | Bukti |
|---|---|---|
| R-01, R-07, R-10, R-12, R-13 | PASS | tanpa gradien, pola latar, blur, bayangan, atau glow |
| R-04, R-08, R-22 | PASS | tanpa ikon, panah, atau ilustrasi; tombol memakai kata |
| R-06 huruf | PASS | alasan tiap huruf ada di `DESIGN.md` |
| R-09 lencana | PASS | tidak ada; status bab ditulis dengan kata |
| R-14 kartu | PASS | tidak ada kartu; novel terakhir dibaca besar, sisanya daftar |
| R-19 gerak | PASS | tidak ada animasi, sesuai MOTION 1 |

## Blok 3: Liveliness

| Pertanyaan | Status | Bukti |
|---|---|---|
| Dial dinyatakan dan sesuai hasil | YA | rak, novel, bacaan, dan formulir punya susunan berbeda |
| Satu fokus per layar | YA | nomor bab besar di rak, novel, dan bacaan; satu tombol utama |
| Jarak sebagai struktur | YA | tidak ada kotak pembungkus, bagian dipisah jarak dan garis tipis |
| Satu aksen | YA | warna novel hanya di nomor bab, tombol utama, dan fokus |
| Ciri khas | YA | nomor bab besar berhuruf sempit dengan warna novelnya |

## Blok 4: Craftsmanship dan Quality Locks

| Aturan | Status | Bukti |
|---|---|---|
| C-1, R-31 alasan | PASS | alasan warna, huruf, bentuk, dan susunan di `DESIGN.md` |
| C-2, C-3, C-4, C-5 | PASS | lihat R-26, R-27, R-32, R-34, R-38 |
| R-05 susunan | PASS | tidak ada hero, kartu fitur, atau footer |
| R-11 radius | PASS | 4px untuk tombol dan input, 0 untuk yang lain |
| R-15 tombol | PASS | "Lanjut bab 12", "Ambil novel", "Coba terjemahkan lagi" |
| R-16 kata pemasaran | PASS | tidak ada |
| R-20, R-30 identitas | PASS | tidak meniru produk lain; nomor bab dan warna per novel |
| R-21 tema | PASS | ikut perangkat, bisa diganti di "Aa" |
| R-29 warna | PASS | netral ditambah satu warna novel; rak boleh beberapa karena warna itu penanda novel |

## Checklist antislop-ui

Semua YA. Yang belum tercakup di atas: tanpa emoji, tanpa titik status, tanpa garis warna di tepi kiri, tanpa sidebar bawaan. Kolom kosong tetap kosong, dan keadaan kosong menyebut sebab serta langkah berikutnya.

## Daftar klik (R-35)

| Kontrol | Yang terjadi |
|---|---|
| Masuk | sandi salah ditolak dengan pesan, sandi benar membuka rak, juga saat JavaScript belum siap |
| Tambah novel, Ambil novel | tautan salah dijelaskan dan isian tetap ada; tautan benar membuka novel dan mengambil 120 bab |
| Perbarui daftar bab | muncul keterangan mengambil, lalu hilang setelah selesai |
| 101 sampai 120, 1 sampai 100 | daftar bab berganti |
| Mulai bab 1, Lanjut bab 2 | membuka bab yang benar di posisi terakhir |
| Terjemahan siap, tampilkan | teks berganti ke Indonesia, sebelumnya tidak berubah sendiri |
| EN | bahasa berganti, paragraf bergeser paling banyak 2px |
| Aa: tema, ukuran, jarak baris, Tutup, Escape | berlaku langsung, bertahan setelah dimuat ulang, fokus kembali ke tombol |
| Bab 2, Bab 1234, Daftar bab, judul novel | pindah ke halaman yang benar |
| Posisi baca di browser kedua | paragraf yang sama, selisih paling banyak 2px; tab lama yang dimuat ulang tidak menggeser posisi terbaru |
| Coba lagi (situs menolak) | pemberitahuan hilang dan pengambilan dilanjutkan |
| Buka rak buku, Buka pengaturan | membuka halaman yang benar |
| Coba ambil lagi, Coba terjemahkan lagi | bab diambil atau diterjemahkan ulang |
| Simpan pengaturan | angka salah dijelaskan dan fokus pindah ke kolomnya; angka benar tersimpan |
| Bandingkan hasil beberapa model, Mulai bandingkan | satu model gagal dengan pesan, model lain tetap selesai |
| Tampilkan 15 paragraf lainnya | bagian terbuka |
| Pakai model ini, Bandingkan lagi | menjadi model utama, lalu kembali ke formulir |
| Kembali ke rak buku (404) | membuka rak |

**Diperiksa dari kode saja, tidak diklik:** "Muat ulang" di halaman galat server (`src/app/error.tsx`), karena galatnya tidak bisa dipicu tanpa merusak aplikasi, dan "Buka rak buku" di halaman perbandingan saat belum ada bab.

Hasil setelah perbaikan dari tinjauan kode: `./e2e` 33 dari 33 lulus, `./dev npm run check` 254 dari 254 lulus. Tidak ada galat console dan tidak ada permintaan ke situs lain.
