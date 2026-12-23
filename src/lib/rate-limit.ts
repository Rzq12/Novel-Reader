/** Pembatas sederhana di memori. Cukup karena web berjalan sebagai satu proses. */
const windows = new Map<string, { start: number; count: number }>();
const MAX_KEYS = 10_000;

export function allow(key: string, limit: number, windowMs: number, now: number): boolean {
  const current = windows.get(key);
  if (!current || now - current.start >= windowMs) {
    if (windows.size >= MAX_KEYS) windows.clear();
    windows.set(key, { start: now, count: 1 });
    return true;
  }
  return ++current.count <= limit;
}
