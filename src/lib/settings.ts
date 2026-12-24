import { inArray } from 'drizzle-orm';
import { decrypt, encrypt } from './crypto';
import { writeTx, type Db } from './db/client';
import { settings } from './db/schema';

export const DEFAULT_STYLE = [
  'Terjemahkan ke Bahasa Indonesia yang luwes dan enak dibaca sebagai novel, bukan kata per kata.',
  'Dialog memakai "aku" dan "kamu", disesuaikan dengan hubungan dan sifat tokohnya.',
  'Nama jurus, sihir, dan kemampuan tetap dalam bahasa Inggris, misalnya Fireball.',
  'Sapaan Korea tetap dipakai, misalnya hyung dan noona.',
  'Jangan sensor, jangan ringkas, dan jangan menambah isi yang tidak ada di teks asli.',
].join('\n');

export interface Settings {
  baseUrl: string;
  hasApiKey: boolean;
  mainModel: string | null;
  backupModel: string | null;
  dailyLimit: number;
  windowSize: number;
  /** Semua bab diambil dan diterjemahkan saat antrean kosong, tanpa menunggu dibuka. */
  autoAll: boolean;
  style: string;
}

export type SettingsPatch = Partial<Omit<Settings, 'hasApiKey'>> & { apiKey?: string };

const DEFAULTS: Omit<Settings, 'hasApiKey'> = {
  baseUrl: 'https://9router.riezqidr.my.id/v1',
  mainModel: null,
  backupModel: null,
  dailyLimit: 100,
  windowSize: 5,
  autoAll: true,
  style: DEFAULT_STYLE,
};

const KEYS = Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[];

export function readSetting(db: Db, key: string): string | null {
  return db.select().from(settings).where(inArray(settings.key, [key])).get()?.value ?? null;
}

export function writeSetting(db: Db, key: string, value: string): void {
  db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}

export function getSettings(db: Db): Settings {
  const rows = db.select().from(settings).where(inArray(settings.key, [...KEYS, 'apiKey'])).all();
  const stored = Object.fromEntries(rows.filter((r) => r.key !== 'apiKey').map((r) => [r.key, JSON.parse(r.value)]));
  return { ...DEFAULTS, ...stored, hasApiKey: rows.some((r) => r.key === 'apiKey') };
}

/** null kalau belum diisi atau APP_SECRET sudah berganti. */
export function getApiKey(db: Db, secret: string): string | null {
  const token = readSetting(db, 'apiKey');
  if (!token) return null;
  try {
    return decrypt(token, secret);
  } catch {
    return null;
  }
}

/** Setelah APP_SECRET berganti, kunci lama tidak berguna. Dihapus supaya aplikasi meminta kunci baru. */
export function dropUnreadableApiKey(db: Db, secret: string): void {
  if (getApiKey(db, secret) === null) db.delete(settings).where(inArray(settings.key, ['apiKey'])).run();
}

export function saveSettings(db: Db, secret: string, patch: SettingsPatch): void {
  writeTx(db, () => {
    for (const key of KEYS) if (patch[key] !== undefined) writeSetting(db, key, JSON.stringify(patch[key]));
    if (patch.apiKey) writeSetting(db, 'apiKey', encrypt(patch.apiKey, secret));
  });
}
