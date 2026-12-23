/**
 * Memajukan atau memundurkan jam proses ini supaya sekarang sama dengan FAKE_NOW, lalu jamnya berjalan biasa.
 * Dipakai tes tampilan, karena sapaan dan tanggal di halaman ikut berubah setiap hari.
 */
if (process.env.FAKE_NOW) {
  const Real = Date;
  const shift = Real.parse(process.env.FAKE_NOW) - Real.now();
  globalThis.Date = class extends Real {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(Real.now() + shift);
      else super(...(args as [number]));
    }
    static override now(): number {
      return Real.now() + shift;
    }
    // Next.js menyalin isi Date tanpa melihat induknya, jadi dua fungsi ini harus ditulis lagi.
    static override parse = Real.parse;
    static override UTC = Real.UTC;
  } as DateConstructor;
}
