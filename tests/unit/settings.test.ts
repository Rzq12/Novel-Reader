import { expect, test } from 'vitest';
import { settings } from '@/lib/db/schema';
import { dropUnreadableApiKey, getApiKey, getSettings, saveSettings } from '@/lib/settings';
import { SECRET, testDb } from '../helpers/db';

test('API key yang tidak terbaca lagi dihapus, supaya pemilik diminta mengisinya', () => {
  const db = testDb();
  saveSettings(db, SECRET, { apiKey: 'k' });
  dropUnreadableApiKey(db, SECRET);
  expect(getSettings(db).hasApiKey).toBe(true);
  dropUnreadableApiKey(db, `${SECRET}-baru`);
  expect(getSettings(db).hasApiKey).toBe(false);
});

test('nilai awal', () => {
  expect(getSettings(testDb())).toMatchObject({
    baseUrl: 'https://9router.riezqidr.my.id/v1',
    dailyLimit: 100,
    windowSize: 5,
    hasApiKey: false,
    mainModel: null,
    backupModel: null,
  });
});

test('petunjuk gaya awal memuat keputusan pemilik', () => {
  const { style } = getSettings(testDb());
  for (const word of ['aku', 'kamu', 'Fireball', 'hyung', 'noona', 'sensor', 'ringkas']) expect(style).toContain(word);
});

test('API key tersimpan terenkripsi dan tidak ikut di getSettings', () => {
  const db = testDb();
  saveSettings(db, SECRET, { apiKey: 'rahasia-123' });
  expect(JSON.stringify(db.select().from(settings).all())).not.toContain('rahasia-123');
  expect(getApiKey(db, SECRET)).toBe('rahasia-123');
  expect(getSettings(db).hasApiKey).toBe(true);
  expect(JSON.stringify(getSettings(db))).not.toContain('rahasia-123');
});

test('API key tidak bisa dibaca dengan APP_SECRET lain', () => {
  const db = testDb();
  saveSettings(db, SECRET, { apiKey: 'rahasia-123' });
  expect(getApiKey(db, `${SECRET}-lain`)).toBeNull();
});

test('menyimpan sebagian tidak mengubah yang lain', () => {
  const db = testDb();
  saveSettings(db, SECRET, { apiKey: 'k', mainModel: 'model-a' });
  saveSettings(db, SECRET, { dailyLimit: 20 });
  expect(getSettings(db)).toMatchObject({ mainModel: 'model-a', dailyLimit: 20, windowSize: 5, hasApiKey: true });
});
