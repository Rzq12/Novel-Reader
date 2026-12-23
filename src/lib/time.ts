const DAY = 86_400_000;
const WIB = 7 * 3_600_000;

/** Tanggal di WIB (UTC+7), format YYYY-MM-DD. */
export const wibDate = (now: Date): string => new Date(now.getTime() + WIB).toISOString().slice(0, 10);

/** Pukul 00.00 WIB berikutnya. */
export const nextWibMidnight = (now: Date): Date =>
  new Date((Math.floor((now.getTime() + WIB) / DAY) + 1) * DAY - WIB);
