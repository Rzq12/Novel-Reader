# Novel Reader Tahap 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pemilik bisa login, menambah novel lewat tautan HangulPlanet, dan membacanya dalam Bahasa Indonesia di `novel.riezqidr.my.id`.

**Architecture:** Satu container berisi dua proses yang berbagi satu file SQLite: `web` (Next.js) dan `worker`. Web hanya menulis pekerjaan ke antrean. Worker mengerjakannya di dua jalur terpisah, `source` (scraping) dan `ai` (terjemahan), supaya mengambil bab tidak menunggu terjemahan selesai.

**Tech Stack:** Node 24 LTS, Next.js 16.5, React 19.3, TypeScript, Tailwind 4, better-sqlite3 13 + Drizzle 0.45, cheerio, robots-parser, zod, esbuild (worker), Vitest 5, Playwright 1.66.

**Spec:** `docs/superpowers/specs/2026-12-23-novel-reader-design.md`, dengan arah tampilan di `DESIGN.md`.

## Global Constraints

- Node tidak ada di server. Semua perintah dijalankan lewat `./dev <perintah>` (Docker, batas memori 2 GB).
- Semua halaman dan API wajib login, kecuali `/login` dan `/api/health`. Pemeriksaan dilakukan di setiap halaman, route, dan server action, tidak hanya di `proxy.ts`.
- Server hanya mengambil `https://hangulplanet.com/novel/...` dan `/robots.txt`, termasuk setelah redirect. Sakuraze tidak pernah diakses.
- User-Agent scraping: `NovelReader/1.0 (personal reading app)`. Satu permintaan pada satu waktu, jeda minimal 5 detik.
- Hanya bab gratis. Kalau ditolak (403, 429, CAPTCHA): berhenti dan beri tahu, tidak mengakali.
- Batas awal 100 bab per hari, reset pukul 00.00 WIB (UTC+7, tidak bergantung zona waktu server). Jendela awal 5 bab.
- HTML dari sumber atau AI tidak pernah ditampilkan langsung. Dilarang memakai `dangerouslySetInnerHTML`.
- API key tidak pernah dikirim ke browser atau ditulis ke log.
- Tes tidak memakai jaringan luar dan tidak memuat teks novel asli.
- Tampilan mengikuti `DESIGN.md` serta aturan antislop dan antislop-ui. Teks UI berbahasa Indonesia, tanpa tanda pisah panjang dan emoji.
- Tidak ada kontrol untuk fitur tahap 2 dan 3 (tombol browser, upload, rentang bab, daftar istilah, terjemahkan ulang bab yang sudah berhasil).
- Pesan commit diakhiri baris atribusi yang berlaku di sesi.

## Review Focus

1. **Bab memuat elemen selain `<p>` dan `<strong>`** (daftar, garis pemisah, kutipan, gambar): tidak ada teks yang hilang diam-diam. Tes di Task 4.
2. **AI menjawab dengan nomor lengkap, tetapi isinya masih Inggris atau sangat diringkas**: dianggap gagal, bukan disimpan. Tes di Task 7.
3. **Prefetch, refresh, atau dua tab** membuka bab yang sama: tidak menambah pekerjaan dan tidak memotong kuota dua kali. Tes di Task 6 dan 10.
4. **Tab laptop lama masih terbuka saat pemilik membaca di HP**: tab lama tidak menimpa posisi baca terbaru. Tes di Task 10.
5. **Nomor bab melompat, atau pemilik di bab terakhir**: "5 bab berikutnya" mengikuti urutan bab yang ada, dan tidak ada tombol ke bab yang tidak ada. Tes di Task 6 dan 10.

## Struktur file

```
dev, compose.dev.yaml, Dockerfile, start.sh, .env.example
src/lib/db/{schema,client}.ts        tabel dan koneksi
src/lib/{env,crypto,settings,time}.ts
src/lib/auth/{password,session,throttle}.ts
src/lib/text/inline.tsx              teks bertanda tebal/miring menjadi React
src/lib/sources/hangulplanet/{url,parse,client}.ts
src/lib/jobs/{queue,quota,reading}.ts
src/lib/ai/{client,prompt,response,translate}.ts
src/worker/{index,loop,handlers,maintenance}.ts
src/app/...                          halaman, route, server action
src/components/...
tests/unit/**, tests/e2e/**, tests/helpers/{fake-ai,db,fixtures}.ts
```

---

### Task 1: Kerangka proyek dan tema

**Files:** Create: `dev`, `compose.dev.yaml`, `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/app/{layout,page}.tsx`, `src/app/globals.css`, `src/lib/theme.ts`. Test: `tests/unit/theme.test.ts`

**Interfaces:**
- Produces: `type Hue = 'lumut'|'bata'|'tembaga'|'nila'|'laut'|'plum'`; `HUES: Record<Hue, {light: string; dark: string}>`; `BASE: Record<'light'|'dark', {bg; surface; ink; muted: string}>`; skrip npm `test`, `typecheck`, `build`, `e2e`.

- [ ] **Step 1:** `git init -b main`. Buat `compose.dev.yaml` dengan layanan `app` (`node:24-bookworm-slim`, `mem_limit: 2g`, user 1000, repo di-mount) dan `e2e` (`mcr.microsoft.com/playwright:v1.66.1`, profil terpisah). `./dev` menjalankan `docker compose -f compose.dev.yaml run --rm app "$@"`.
- [ ] **Step 2:** Pasang dependensi dengan versi terkunci. Atur `output: 'standalone'`, `serverExternalPackages: ['better-sqlite3']`, dan header `X-Robots-Tag: noindex` untuk semua alamat. Kalau `next build` menolak TypeScript 7, pakai rilis 6 terbaru dan catat di commit.
- [ ] **Step 3: Tulis tes yang gagal**

```ts
test.each(['light', 'dark'] as const)('kontras %s memenuhi AA', (mode) => {
  const b = BASE[mode];
  for (const bg of [b.bg, b.surface])
    for (const fg of [b.ink, b.muted, ...Object.values(HUES).map((h) => h[mode])])
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
});
test('globals.css memakai nilai yang sama dengan theme.ts', () => {
  for (const hex of allThemeHexes()) expect(css.toLowerCase()).toContain(hex.toLowerCase());
});
```

- [ ] **Step 4:** `./dev npm test`. Harus gagal karena `theme.ts` belum ada.
- [ ] **Step 5:** Isi `theme.ts` dan `globals.css` dengan token dari `DESIGN.md`. Tema mengikuti `data-theme` di `<html>`, dan memakai `prefers-color-scheme` kalau isinya `system`. Lapisan dasar mengatur kursor kontrol, fokus 2px `--hue`, serta `prefers-reduced-motion`. Font dipasang dari paket `@fontsource-variable/{literata,sofia-sans,sofia-sans-extra-condensed}`.
- [ ] **Step 6:** `./dev npm test && ./dev npm run typecheck && ./dev npm run build`. Semua lulus.
- [ ] **Step 7:** Commit `chore: scaffold project and theme`, termasuk `docs/` dan `DESIGN.md`.

### Task 2: Database, pengaturan, dan enkripsi

**Files:** Create: `src/lib/db/{schema,client}.ts`, `drizzle.config.ts`, `drizzle/` (dibuat drizzle-kit), `src/lib/{env,crypto,settings,time}.ts`, `tests/helpers/db.ts`. Test: `tests/unit/{settings,time,schema}.test.ts`

**Interfaces:**
- Produces:
  - `openDb(path: string): Db` (WAL, `foreign_keys=ON`, `busy_timeout=5000`, migrasi otomatis); `testDb(): Db`
  - `env: { DATA_DIR; APP_ORIGIN; APP_SECRET; ADMIN_PASSWORD }`, divalidasi zod. `APP_SECRET` minimal 32 karakter.
  - `encrypt(plain, secret): string`, `decrypt(token, secret): string` (AES-256-GCM)
  - `getSettings(db): Settings` dengan `{ baseUrl; hasApiKey: boolean; mainModel; backupModel: string|null; dailyLimit; windowSize; style }`; `getApiKey(db, secret): string|null`; `saveSettings(db, secret, patch)`
  - `wibDate(now: Date): string`, `nextWibMidnight(now: Date): Date`

Tabel, sebagai tambahan atas bagian 7 di spec:

| Tabel | Kolom yang ditentukan |
|---|---|
| `novels` | `hue`, `notice`, `source_url` unik |
| `chapters` | `number` integer, `title_src`, `title_id`, `paragraphs_src`/`paragraphs_id` (JSON, null kalau belum ada), `fetch_error`, `translate_error`; unik `(novel_id, number)` |
| `glossary_terms` | unik `(novel_id, source)` tanpa membedakan huruf besar; `locked` awal false |
| `reading_progress` | satu baris per novel |
| `jobs` | `type`, `lane`, `target_id`, `payload`, `priority`, `status` (`queued/running/done/failed`), `run_after`, `quota_date`, `error`; unik `(type, target_id)` selama `queued` atau `running` |
| `lane_state` | `lane`, `paused_until`, `needs_action`, `notice`, `last_request_at` |
| `sessions`, `login_attempts` | hash token dan kedaluwarsa; IP dan waktu |
| `model_tests`, `model_test_results` | bab; model, paragraf, galat, durasi |

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test('nilai awal', () => expect(getSettings(testDb())).toMatchObject({
  baseUrl: 'https://9router.riezqidr.my.id/v1', dailyLimit: 100, windowSize: 5, hasApiKey: false }));
test('API key tersimpan terenkripsi', () => {
  saveSettings(db, SECRET, { apiKey: 'rahasia-123' });
  expect(rawSettingsDump(db)).not.toContain('rahasia-123');
  expect(getApiKey(db, SECRET)).toBe('rahasia-123');
  expect(JSON.stringify(getSettings(db))).not.toContain('rahasia-123');
});
test('batas hari WIB', () => {
  expect(wibDate(new Date('2026-12-23T16:59:59Z'))).toBe('2026-12-23');
  expect(wibDate(new Date('2026-12-23T17:00:00Z'))).toBe('2026-12-24');
  expect(nextWibMidnight(new Date('2026-12-23T17:00:00Z')).toISOString()).toBe('2026-12-24T17:00:00.000Z');
});
test('nomor bab unik per novel', () => expect(() => insertSameChapterTwice(db)).toThrow());
```

- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi sesuai Interfaces. `style` awal memuat semua petunjuk gaya dari spec bagian 5.
- [ ] **Step 4:** `./dev npm test`. Lulus.
- [ ] **Step 5:** Commit `feat: add database, settings and encryption`.

### Task 3: Login

**Files:** Create: `src/lib/auth/{password,session,throttle}.ts`, `src/proxy.ts`, `src/app/login/{page.tsx,actions.ts}`, `src/app/api/health/route.ts`. Test: `tests/unit/auth.test.ts`

**Interfaces:**
- Consumes: `Db`, `env` dari Task 2
- Produces: `syncAdminPassword(db, password): void` (scrypt; kalau env berubah, hash diganti dan semua sesi dihapus); `verifyPassword(db, password): boolean`; `createSession(db, now): string`; `readSession(db, token, now): boolean`; `loginAllowed(db, ip, now): boolean`; `recordFailure(db, ip, now)`; `requireSession(): Promise<void>` untuk halaman dan server action (mengarahkan ke `/login`); `requireApiSession(req): Response|null` (401; untuk metode selain GET juga menolak `Origin` yang berbeda dari `APP_ORIGIN`)

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test('sesi berlaku 30 hari', () => {
  const t = createSession(db, T0);
  expect(readSession(db, t, addDays(T0, 29))).toBe(true);
  expect(readSession(db, t, addDays(T0, 31))).toBe(false);
  expect(rawSessionsDump(db)).not.toContain(t);
});
test('dikunci setelah 5 kali gagal dalam 15 menit', () => {
  for (let i = 0; i < 5; i++) recordFailure(db, '1.1.1.1', T0);
  expect(loginAllowed(db, '1.1.1.1', addMinutes(T0, 14))).toBe(false);
  expect(loginAllowed(db, '2.2.2.2', T0)).toBe(true);
  expect(loginAllowed(db, '1.1.1.1', addMinutes(T0, 16))).toBe(true);
});
test('30 kegagalan dari IP mana pun mengunci semua', () => { /* 30 IP berbeda, IP baru ditolak */ });
test('ganti kata sandi env menghapus sesi lama', () => { /* syncAdminPassword dua kali, readSession false */ });
```

- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi. IP dibaca dari `cf-connecting-ip`, lalu `x-forwarded-for`. Cookie `HttpOnly`, `Secure`, `SameSite=Lax`. `proxy.ts` hanya mengalihkan permintaan tanpa cookie. Galat login: "Kata sandi salah." dan "Terlalu banyak percobaan. Coba lagi dalam 15 menit."
- [ ] **Step 4:** Tambahkan tes yang memindai semua `page.tsx`, `route.ts`, dan `actions.ts` di `src/app`: setiap file harus memanggil `requireSession` atau `requireApiSession`, kecuali `login` dan `health`.
- [ ] **Step 5:** `./dev npm test`. Lulus. Commit `feat: add single-account login`.

### Task 4: Pembaca halaman HangulPlanet

**Files:** Create: `src/lib/sources/hangulplanet/{url,parse}.ts`, `src/lib/text/inline.tsx`, `tests/helpers/fixtures.ts`. Test: `tests/unit/hangulplanet-parse.test.ts`, `tests/unit/inline.test.tsx`

**Interfaces:**
- Produces:
  - `normalizeNovelUrl(input: string): string|null`; `isAllowedUrl(url: string): boolean`
  - `parseNovel(html): { title: string; synopsis: string; listPages: number }`
  - `parseChapterList(html): { chapters: { number: number; title: string; url: string }[]; skipped: number }`
  - `parseChapter(html): { title: string; paragraphs: string[] }`; melempar `ChapterUnavailableError` atau `ParseError`
  - `renderInline(text: string): ReactNode[]`. Format teks: `**tebal**`, `*miring*`, dan bintang asli ditulis `\*`.

- [ ] **Step 1:** Buat fixture dengan struktur yang dicatat di spec bagian 6, berisi kalimat buatan sendiri.
- [ ] **Step 2: Tulis tes yang gagal**

```ts
test.each([
  ['https://hangulplanet.com/novel/abc/chapter-1', 'https://hangulplanet.com/novel/abc'],
  ['https://hangulplanet.com/novel/abc?order=asc#chapters', 'https://hangulplanet.com/novel/abc'],
  ['https://hangulplanet.com.jahat.id/novel/abc', null],
  ['http://hangulplanet.com/novel/abc', null],
  ['https://sakuraze.vercel.app/novel/abc', null],
])('normalizeNovelUrl %s', (i, o) => expect(normalizeNovelUrl(i)).toBe(o));

test('daftar bab hanya dari #chapters, urut naik, tanpa duplikat', () =>
  expect(parseChapterList(LIST_HTML).chapters.map((c) => c.number)).toEqual([1, 2, 4]));
test('alamat bab yang tak dikenal dihitung', () => expect(parseChapterList(LIST_ODD).skipped).toBe(1));

test('semua elemen teks ikut terbaca', () =>
  expect(parseChapter(CHAPTER_MIXED).paragraphs).toEqual([
    '**Kata pembuka**', 'Kalimat *miring* dan \\*bintang\\*.', 'Butir satu', 'Butir dua', '\\* \\* \\*', 'Kutipan', '[Gambar]', 'Penutup']));
test('teks di luar elemen yang dikenal melempar ParseError', () =>
  expect(() => parseChapter(CHAPTER_LOOSE_TEXT)).toThrow(ParseError));
test('bab terkunci', () => expect(() => parseChapter(CHAPTER_LOCKED)).toThrow(ChapterUnavailableError));
test('komentar pembaca tidak ikut', () => expect(parseChapter(CHAPTER_WITH_COMMENTS).paragraphs.join()).not.toContain('KOMENTAR'));
test('HTML dalam teks tampil sebagai teks', () => expect(renderToString(<>{renderInline('<img src=x>')}</>)).toContain('&lt;img'));
```

- [ ] **Step 3:** `./dev npm test`. Harus gagal.
- [ ] **Step 4:** Implementasi dengan cheerio. Setelah membaca bab, bandingkan seluruh teks `.reader-prose` (spasi dirapikan) dengan gabungan paragraf. Kalau tidak sama, lempar `ParseError`.
- [ ] **Step 5:** `./dev npm test`. Lulus. Commit `feat: parse HangulPlanet pages`.

### Task 5: Pengambilan halaman yang sopan

**Files:** Create: `src/lib/sources/hangulplanet/client.ts`. Test: `tests/unit/hangulplanet-client.test.ts`

**Interfaces:**
- Consumes: `isAllowedUrl`, `lane_state`
- Produces: `createSourceClient(deps: { db: Db; fetch: typeof fetch; now: () => Date; sleep: (ms: number) => Promise<void> }): { get(url: string): Promise<string> }`; `SourceBlockedError`, `SourceTransientError`, `SourceNotFoundError`

- [ ] **Step 1: Tulis tes yang gagal**
  - Dua `get` berurutan: `sleep` dipanggil sehingga jaraknya minimal 5000 ms, juga setelah client dibuat ulang (waktu terakhir dibaca dari database).
  - User-Agent persis `NovelReader/1.0 (personal reading app)`.
  - Redirect ke `http://127.0.0.1/` dan `https://contoh.com/` ditolak tanpa permintaan kedua.
  - `robots.txt` melarang alamat: `SourceBlockedError`, halaman tidak diminta. Dibaca ulang setelah 24 jam. 404 berarti boleh, 5xx berarti `SourceTransientError`.
  - 403, 429, atau halaman CAPTCHA (`cf-challenge`, `Just a moment`): `SourceBlockedError`, lalu `lane_state` berisi `needs_action = true` dan pesan.
  - 404: `SourceNotFoundError`. 5xx dan timeout 30 detik: `SourceTransientError`.
  - Respons di atas 5 MB dihentikan.
- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi dengan `redirect: 'manual'` (maksimal 3 kali) dan `robots-parser`.
- [ ] **Step 4:** `./dev npm test`. Lulus. Commit `feat: add polite source client`.

### Task 6: Antrean, kuota, dan jendela baca

**Files:** Create: `src/lib/jobs/{queue,quota,reading}.ts`. Test: `tests/unit/{queue,quota,reading}.test.ts`

**Interfaces:**
- Consumes: skema dan waktu WIB dari Task 2
- Produces:
  - `type JobType = 'refresh_novel'|'fetch_chapter'|'translate_chapter'|'model_test'`; dua yang pertama di jalur `source`, sisanya `ai`
  - `enqueue(db, { type, targetId, priority, payload? }): number` (kalau sudah aktif, kembalikan id lama dan pakai prioritas yang lebih tinggi)
  - `claimNext(db, lane, now): Job|null`, `complete(db, id)`, `fail(db, id, message)`, `defer(db, id, runAfter)`, `requeueRunning(db): number`
  - `reserveQuota(db, job, limit, now): boolean` (sekali per pekerjaan per hari)
  - `openChapter(db, chapterId): void`, `retryChapter(db, chapterId): void`, `neighbors(db, chapterId): { prev: number|null; next: number|null }`
  - `chapterState(db, chapterId): 'belum_diambil'|'antre'|'diterjemahkan'|'gagal'`

Aturan: angka prioritas kecil didahulukan. Bab yang dibuka 0, bab di depannya 1. Urutan berikutnya memakai nomor bab. `translate_chapter` tidak diambil selama teks aslinya belum ada. Bab yang pernah gagal tidak antre lagi secara otomatis, hanya lewat `retryChapter`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test('jendela mengikuti urutan bab yang ada', () => {
  seedChapters(db, [1, 2, 4, 5, 9, 10, 11]);
  openChapter(db, id(2));
  expect(queuedNumbers(db, 'translate_chapter')).toEqual([2, 4, 5, 9, 10, 11]);
});
test('membuka dua kali tidak menggandakan pekerjaan', () => {
  openChapter(db, id(2)); openChapter(db, id(2));
  expect(queuedNumbers(db, 'translate_chapter')).toHaveLength(6);
});
test('bab yang dibuka menyalip antrean', () => { openChapter(db, id(1)); openChapter(db, id(9)); expect(claimNumber(db, 'ai')).toBe(9); });
test('bab selesai dan gagal dilewati', () => { /* 4 selesai, 5 gagal: tidak ada di antrean */ });
test('terjemahan menunggu teks asli', () => { openChapter(db, idWithoutText); expect(claimNext(db, 'ai', T0)).toBeNull(); });
test('bab terakhir tidak punya next', () => expect(neighbors(db, id(11)).next).toBeNull());
test('kuota', () => {
  expect(reserveQuota(db, jobA, 1, T0)).toBe(true);
  expect(reserveQuota(db, jobA, 1, T0)).toBe(true);
  expect(reserveQuota(db, jobB, 1, T0)).toBe(false);
  expect(reserveQuota(db, jobB, 1, nextWibMidnight(T0))).toBe(true);
});
test('pekerjaan macet kembali antre', () => { claimNext(db, 'ai', T0); expect(requeueRunning(db)).toBe(1); });
```

- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi. `claimNext` dan `reserveQuota` berjalan dalam transaksi `IMMEDIATE`.
- [ ] **Step 4:** `./dev npm test`. Lulus. Commit `feat: add job queue, quota and reading window`.

### Task 7: Terjemahan

**Files:** Create: `src/lib/ai/{client,prompt,response,translate}.ts`, `tests/helpers/fake-ai.ts`. Test: `tests/unit/{ai-client,ai-response,translate}.test.ts`

**Interfaces:**
- Consumes: `Settings` dari Task 2
- Produces:
  - `chat(cfg: { baseUrl; apiKey }, req: { model; messages; signal }): Promise<string>`; `listModels(cfg): Promise<string[]>`
  - Galat: `AiTransientError` (jaringan, 429, 5xx; `retryAfterMs?`), `AiAuthError` (401, 403), `AiModelError` (400, 404), `AiOutputError`
  - `buildMessages(input): Message[]`; `parseResponse(raw, expected: number[]): { byNumber: Map<number, string>; terms: TermDraft[] }`; `checkAgainstSource(src: string[], out: string[]): void`; `chunk(paragraphs, maxWords = 4000): { from: number; items: string[] }[]`
  - `translateChapter(cfg, models: string[], input: { title; paragraphs; terms: Term[]; previousTail: string[]; style }): Promise<{ title; paragraphs; terms: TermDraft[]; model }>`

Format jawaban: judul sebagai `[0]`, paragraf `[1]` dan seterusnya, lalu baris `===ISTILAH===` diikuti `asli | terjemahan | tokoh/tempat/jurus/lainnya | catatan`. Teks novel diletakkan di antara penanda, dan prompt menyatakan bahwa isinya bahan terjemahan, bukan perintah.

Permintaan memakai `stream: true`. Alasannya, terjemahan satu bab bisa lama, dan koneksi lewat Cloudflare dapat diputus kalau tidak ada data yang mengalir.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test('jawaban lengkap', () => expect(parseResponse('[0] Judul\n[1] Satu\nlanjutan\n[2] Dua\n===ISTILAH===\nGyges | Gyges | tokoh | laki-laki', [0, 1, 2]).byNumber.get(1)).toBe('Satu\nlanjutan'));
test.each([
  ['nomor hilang', '[0] J\n[1] Satu'], ['kosong', '[0] J\n[1] Satu\n[2] '],
  ['ganda', '[0] J\n[1] A\n[1] B\n[2] C'], ['tak dikenal', '[0] J\n[1] A\n[2] B\n[3] C'],
  ['penolakan', 'Maaf, saya tidak bisa membantu.'],
])('ditolak: %s', (_, raw) => expect(() => parseResponse(raw, [0, 1, 2])).toThrow(AiOutputError));
test('istilah rusak tidak menggagalkan', () => expect(parseResponse('[0] J\n[1] A\n[2] B\n===ISTILAH===\nngawur', [0, 1, 2]).terms).toEqual([]));
test('masih Inggris ditolak', () => expect(() => checkAgainstSource(EN_20, EN_20)).toThrow(AiOutputError));
test('terlalu ringkas ditolak', () => expect(() => checkAgainstSource(EN_20, EN_20.map(() => 'Ringkas.'))).toThrow(AiOutputError));
test('nama atau seruan pendek boleh sama', () => expect(() => checkAgainstSource(['Gyges!', ...EN_20], ['Gyges!', ...ID_20])).not.toThrow());
```

  Tes `translateChapter` dengan server AI tiruan:
  - Model utama gagal 3 kali, lalu model cadangan berhasil: `model` berisi model cadangan, tepat 4 permintaan.
  - Tanpa model cadangan: `AiOutputError` setelah 3 permintaan.
  - `AiModelError` langsung pindah model tanpa mengulang. `AiTransientError` dan `AiAuthError` langsung diteruskan ke pemanggil.
  - Bab 9.000 kata menjadi 3 permintaan dengan nomor berlanjut, dan urutan paragraf tetap.
  - Aliran terputus di tengah: `AiTransientError`. `finish_reason: "length"`: `AiOutputError`.
  - Pesan galat tidak memuat API key.
- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi. `checkAgainstSource` menolak kalau lebih dari 30% paragraf berisi minimal 6 kata sama persis dengan aslinya, atau total karakter hasil kurang dari 60% aslinya. Batas waktu 5 menit per permintaan.
- [ ] **Step 4:** `./dev npm test`. Lulus. Commit `feat: add chapter translation`.

### Task 8: Worker

**Files:** Create: `src/worker/{index,loop,handlers,maintenance}.ts`. Test: `tests/unit/{handlers,maintenance}.test.ts`

**Interfaces:**
- Consumes: semua modul Task 4 sampai 7
- Produces: `createHandlers(deps: { db; secret; source; now }): Record<JobType, (job: Job) => Promise<void>>`; `runLane(deps, lane, signal): Promise<void>`; `backupDatabase(db, dir, now): Promise<void>`; `workerHealthy(db, now): boolean`

Perilaku:

| Kejadian | Tindakan |
|---|---|
| `refresh_novel` | Ambil halaman novel dan semua halaman daftar bab, lalu simpan. Bab yang sudah ada tidak ditimpa. |
| `fetch_chapter` gagal permanen | Isi `fetch_error`, gagalkan juga pekerjaan terjemahannya |
| Kuota habis | Tunda ke `nextWibMidnight`, tanpa memanggil AI |
| Galat sementara | Jeda jalur 30 detik, 2 menit, 10 menit, lalu 30 menit (atau `retryAfterMs`). Tidak dihitung sebagai kegagalan. |
| `AiAuthError` | Jalur `ai` berhenti dengan pesan "API key ditolak", lanjut setelah pengaturan disimpan |
| `SourceBlockedError` | Jalur `source` berhenti sampai pemilik menekan "Coba lagi" |
| Terjemahan berhasil | Simpan judul, paragraf, model, dan istilah baru dalam satu transaksi. Istilah yang sudah ada tidak ditimpa. |

- [ ] **Step 1: Tulis tes yang gagal**, satu untuk tiap baris tabel, ditambah:
  - Prompt bab 2 memuat istilah yang ditemukan di bab 1 dan 3 paragraf terakhir terjemahan bab 1.
  - Galat sementara lalu berhasil: kuota terpotong 1.
  - `backupDatabase` menyisakan 7 salinan terbaru, dan salinannya bisa dibuka.
  - `workerHealthy` bernilai false kalau tanda hidup lebih lama dari 2 menit.
- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi. Saat mulai: `requeueRunning`, lalu jalankan dua jalur bersamaan, memeriksa antrean tiap 1 detik. Tanda hidup ditulis tiap 30 detik, dan backup dijalankan pukul 03.00 WIB. `SIGTERM` menghentikan dengan rapi. `/api/health` memakai `workerHealthy`.
- [ ] **Step 4:** `./dev npm test`. Lulus. Commit `feat: add background worker`.

### Task 9: Rak buku, tambah novel, dan halaman novel

**Files:** Create: `src/app/page.tsx` (ganti), `src/app/tambah/{page.tsx,actions.ts}`, `src/app/novel/[id]/page.tsx`, `src/components/{shelf,chapter-number,lane-notice,app-header}.tsx`, `src/lib/novels.ts`. Test: `tests/unit/novels.test.ts`

**Interfaces:**
- Consumes: `normalizeNovelUrl`, `enqueue`, `chapterState`
- Produces: `addNovel(db, url): { id: number } | { error: string }`; `listShelf(db): ShelfItem[]`; `getNovelPage(db, id, page): NovelPage`; `<ChapterNumber value hue size>`; `<LaneNotice lane>`

- [ ] **Step 1: Tulis tes yang gagal**
  - Tautan yang sama dua kali mengembalikan novel yang sama.
  - Tautan situs lain: "Tautan ini bukan halaman novel HangulPlanet."
  - Enam novel pertama mendapat enam warna berbeda.
  - Rak diurutkan dari yang terakhir dibaca. Novel yang belum dibaca memakai bab pertama.
- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi sesuai sketsa `DESIGN.md`. Novel teratas tampil besar, sisanya berupa daftar. Halaman novel memuat 100 bab per halaman dengan status berupa kata.

Isi keadaan khusus:

| Keadaan | Teks |
|---|---|
| Rak kosong | "Belum ada novel. Tempel tautan dari HangulPlanet untuk mulai." + tombol "Tambah novel" |
| Daftar bab sedang diambil | "Mengambil daftar bab. Novel panjang bisa butuh beberapa menit." |
| Sumber menolak | "HangulPlanet menolak permintaan, jadi pengambilan dihentikan." + "Coba lagi" |
| API key belum ada | "API key belum diisi, jadi bab belum bisa diterjemahkan." + "Buka pengaturan" |

- [ ] **Step 4:** `./dev npm test && ./dev npm run build`. Lulus. Commit `feat: add shelf and novel pages`.

### Task 10: Halaman baca

**Files:** Create: `src/app/novel/[id]/bab/[number]/page.tsx`, `src/app/api/chapters/[id]/{open,state,retry}/route.ts`, `src/app/api/progress/route.ts`, `src/components/reader/{reader,reading-settings,use-progress,use-chapter-state}.tsx`, `src/lib/{progress,prefs}.ts`. Test: `tests/unit/{progress,reader}.test.tsx`

**Interfaces:**
- Consumes: `openChapter`, `retryChapter`, `neighbors`, `chapterState`, `renderInline`
- Produces: `saveProgress(db, { novelId, chapterId, paragraph, now })`; `GET /api/chapters/:id/state` berisi `{ state, hasSource, deferredUntil, error }`; `readPrefs(cookie): { theme: 'system'|'light'|'dark'; fontSize: number; lineHeight: number }`

- [ ] **Step 1: Tulis tes yang gagal**
  - Merender halaman bab di server tidak menambah pekerjaan. Antrean hanya bertambah lewat `POST /open` yang dikirim setelah halaman tampil, sehingga prefetch tidak memotong kuota.
  - Posisi baca hanya dikirim setelah pemilik menggulir atau membuka bab. Tab yang hanya kembali aktif tidak mengirim apa pun.
  - Bab belum diterjemahkan: teks Inggris tampil. Saat status berubah, teks tetap sama sampai "Terjemahan siap, tampilkan" ditekan.
  - Tombol `EN` mengganti bahasa, dan paragraf teratas tetap nomor yang sama.
  - Bab pertama tidak punya tombol sebelumnya, bab terakhir tidak punya tombol berikutnya.
  - Cookie pengaturan yang rusak memakai nilai awal.
- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi. Status diperiksa tiap 5 detik dan berhenti saat selesai, gagal, atau ditunda. Posisi dikirim 2 detik setelah berhenti menggulir. Pengaturan baca memakai `<dialog>` dan disimpan per perangkat di cookie.

| Keadaan | Teks |
|---|---|
| Teks asli sedang diambil | "Mengambil bab dari HangulPlanet." |
| Sedang diterjemahkan | "Sedang diterjemahkan. Sementara ini teks Inggrisnya." |
| Gagal | "Belum diterjemahkan: AI tidak memberi hasil yang lengkap." + "Coba terjemahkan lagi" |
| Kuota habis | "Batas harian tercapai. Terjemahan lanjut pukul 00.00 WIB." |
| Bab terakhir | "Ini bab terakhir yang tersedia." |

- [ ] **Step 4:** `./dev npm test && ./dev npm run build`. Lulus. Commit `feat: add reading page`.

### Task 11: Pengaturan dan uji model

**Files:** Create: `src/app/pengaturan/{page.tsx,actions.ts}`, `src/app/pengaturan/uji/{page.tsx,actions.ts}`, `src/app/pengaturan/uji/[id]/page.tsx`. Modify: `src/worker/handlers.ts` (`model_test`). Test: `tests/unit/{settings-actions,model-test}.test.ts`

**Interfaces:**
- Consumes: `saveSettings`, `listModels`, `translateChapter`, `reserveQuota`
- Produces: `startModelTest(db, chapterId, models: string[]): number`, satu pekerjaan `model_test` per model

- [ ] **Step 1: Tulis tes yang gagal**
  - HTML halaman pengaturan tidak memuat API key. Mengosongkan kolom API key mempertahankan key lama.
  - Base URL harus `http` atau `https`. Batas harian 1 sampai 1000, jendela 0 sampai 20.
  - Menyimpan pengaturan melanjutkan jalur `ai` yang berhenti karena API key ditolak.
  - Uji model menerima 1 sampai 3 model berbeda, memotong kuota 1 per model, dan tidak mengubah terjemahan bab.
  - Satu model gagal: hasil model lain tetap tampil.
- [ ] **Step 2:** `./dev npm test`. Harus gagal.
- [ ] **Step 3:** Implementasi. Daftar model diambil dari `/models` sebagai saran, dan nama model tetap bisa diketik. Hasil uji berdampingan di laptop dan bertumpuk di HP, masing-masing dengan durasi asli dan tombol "Pakai model ini".
- [ ] **Step 4:** `./dev npm test && ./dev npm run build`. Lulus. Commit `feat: add settings and model comparison`.

### Task 12: Container produksi, tes browser, dan pemeriksaan tampilan

**Files:** Create: `Dockerfile`, `start.sh`, `.dockerignore`, `playwright.config.ts`, `tests/e2e/{worker.ts,reading.spec.ts}`, `anti-slop/gate-tahap-1.md`, `README.md`

- [ ] **Step 1:** Tulis `reading.spec.ts` untuk layar 390x844 dan 1280x800. `tests/e2e/worker.ts` memakai `createHandlers` dengan sumber dan AI tiruan, sehingga kode produksi tidak punya jalan pintas khusus tes. Skenario:
  - Tanpa login, `/`, `/novel/1`, dan `/api/chapters/1/state` tidak membocorkan isi.
  - Login, tambah novel, buka bab 1, tunggu terjemahan, ganti ke teks asli, buka bab 2, kembali ke rak, lalu lanjut di posisi yang sama dari browser kedua.
  - Semua alur di atas bisa dilakukan dengan keyboard saja.
  - Tidak ada gulir horizontal dan tidak ada galat di console, di mode terang dan gelap.
- [ ] **Step 2:** Buat `Dockerfile` bertahap (`node:24-bookworm-slim`, pengguna non-root, `VOLUME /data`, port 3000, `HEALTHCHECK` ke `/api/health`). Batasi memori build dengan `NODE_OPTIONS=--max-old-space-size=1536`. `start.sh` menjalankan `web` dan `worker`, dan keluar kalau salah satu mati.
- [ ] **Step 3:** Jalankan image di komputer ini tanpa domain. Matikan proses worker: container harus berhenti. Nyalakan lagi: data tetap ada.
- [ ] **Step 4:** `./dev npm run e2e`. Lulus.
- [ ] **Step 5:** Klik setiap kontrol satu per satu, lalu isi `anti-slop/gate-tahap-1.md` dengan Delivery Gate antislop dan checklist antislop-ui, lengkap dengan buktinya. Kalau ada yang FAIL, perbaiki dulu.
- [ ] **Step 6:** Commit `feat: add production image and browser tests`.

### Task 13: Deploy dan uji nyata

Langkah 1 dan 2 menunggu izin pemilik saat dijalankan, karena membuat repo dan layanan baru.

- [ ] **Step 1:** Buat repo privat `novel-reader` di GitHub, mengikuti pola Kanban-Board, lalu push.
- [ ] **Step 2:** Buat aplikasi di Dokploy: build dari `Dockerfile`, volume `/data`, domain `novel.riezqidr.my.id` ke port 3000, satu replika. Pemilik mengisi `ADMIN_PASSWORD`. `APP_SECRET` dibuat acak.
- [ ] **Step 3:** Pastikan tanpa login semua halaman mengarah ke `/login`, dan `/api/health` menjawab 200.
- [ ] **Step 4:** Pemilik mengisi API key di halaman pengaturan.
- [ ] **Step 5:** Tambahkan novel contoh dari HangulPlanet. Pastikan 143 bab gratis terdaftar (atau jumlah terbaru di situsnya) dan User-Agent aplikasi diterima. Kalau ditolak, berhenti dan laporkan.
- [ ] **Step 6:** Uji sampai tiga model pada bab 1. Pemilik memilih model utama dan cadangan.
- [ ] **Step 7:** Baca bab 1 sampai 3 di HP. Periksa konsistensi nama, dan bab berikutnya yang sudah siap.
- [ ] **Step 8:** Catat pemakaian memori container dan hasil uji di `README.md`, lalu commit.
