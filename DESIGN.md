# Novel Saya: arah desain

Dipilih pemilik 2026-12-23: gaya **majalah fantasi**. Tiap novel punya warna sendiri, nomor bab tampil besar, dan halaman baca tetap tenang. Rincian di bawah adalah usulan Claude dari arah itu.

**Design Read:** aplikasi baca pribadi untuk satu orang yang membaca lama di HP, bergaya majalah fiksi.

**Dial: ENERGY 2 / RHYTHM 2 / MOTION 1**

## Ciri khas

Nomor bab besar dengan huruf sempit, memakai warna novelnya. Muncul di rak buku, halaman novel, dan pembuka setiap bab. Isinya nyata: nomor itu memberi tahu posisi baca.

## Warna

| Token | Terang | Gelap | Dipakai untuk |
|---|---|---|---|
| `--bg` | `#F3F5F2` | `#12171A` | latar |
| `--surface` | `#E6EAE4` | `#1D2428` | input, panel, baris aktif |
| `--ink` | `#1A201D` | `#D6DCD8` | teks |
| `--muted` | `#55605A` | `#98A39D` | teks sekunder |

Warna novel (`--hue`), satu per novel:

| Nama | Terang | Gelap |
|---|---|---|
| lumut | `#2A6240` | `#8CCB9F` |
| bata | `#9A3526` | `#F0A08E` |
| tembaga | `#7E500C` | `#E0B263` |
| nila | `#34468F` | `#A8B7F2` |
| laut | `#0C5F69` | `#7CCAD3` |
| plum | `#752B59` | `#E6A5CA` |

- Kontras sudah dihitung: semua pasangan teks dan latar minimal 5,4:1.
- Halaman novel dan halaman baca hanya memakai satu warna novel. Rak buku boleh menampilkan beberapa, karena warna itulah penanda novelnya.
- `--hue` hanya untuk nomor bab, tombol utama, dan fokus keyboard. Teks bacaan selalu `--ink`.
- Halaman tanpa novel (login, pengaturan) memakai `--ink` untuk tombol utama.
- Status gagal disampaikan dengan kata, bukan warna saja.

## Huruf

- **Literata** untuk teks bacaan: dirancang untuk membaca buku di layar.
- **Sofia Sans Extra Condensed** untuk nomor bab dan judul: nomor empat digit tetap muat besar di layar HP.
- **Sofia Sans** untuk tombol dan label: satu keluarga dengan huruf judul.
- Ukuran baca awal 19px, bisa diatur 16 sampai 26px. Jarak baris awal 1,7. Lebar teks maksimal 66 karakter.
- Tanpa huruf kapital renggang dan tanpa monospace.

## Bentuk dan jarak

- Radius: 4px untuk tombol dan input, 0 untuk yang lain. Kesan cetakan, bukan kartu.
- Tanpa bayangan, gradien, blur, atau glow. Pemisah memakai jarak dan garis tipis.
- Skala jarak: 4, 8, 16, 24, 40, 64px.
- Tidak ada library ikon. Tombol memakai kata: "Tambah", "Pengaturan", "Aa", "EN". Ini menggantikan simbol di sketsa dokumen desain.
- Gerak hanya pada hover, fokus, dan tekan.

## Layar (lebar HP)

Rak buku, dengan novel yang terakhir dibaca sebagai fokus:

```
Novel Saya              Tambah   Pengaturan

12        I Picked Up a Grimoire
          and Became a Wizard
          Bab 12 dari 143
          [ Lanjut bab 12 ]

-------------------------------------------
3    A Hotelier's Guide to...        Lanjut
     Bab 3 dari 5
```

Halaman baca, dengan teks sebagai fokus:

```
Grimoire                        Aa      EN
-------------------------------------------
12
Judul bab yang sudah diterjemahkan

Paragraf ...

Paragraf ...

Bab 11                              Bab 13
```

## Kata-kata

- Bahasa Indonesia sehari-hari. Tombol menyebut tindakannya: "Lanjut bab 12", "Ambil novel", "Coba terjemahkan lagi".
- Pesan galat menyebut apa yang gagal dan langkah berikutnya.
- Tanpa tanda pisah panjang dan tanpa emoji.
- Tidak ada logo. Nama aplikasi ditulis sebagai teks "Novel Saya".
