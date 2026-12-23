import { expect, test } from 'vitest';
import { syncAdminPassword, verifyPassword } from '@/lib/auth/password';
import { deviceToken, isKnownDevice } from '@/lib/auth/device';
import { createSession, readSession } from '@/lib/auth/session';
import { loginAllowed, recordFailure } from '@/lib/auth/throttle';
import { sessions, settings } from '@/lib/db/schema';
import { addDays, addMinutes, T0, testDb } from '../helpers/db';

test('kata sandi disimpan sebagai hash', () => {
  const db = testDb();
  syncAdminPassword(db, 'sandi-panjang');
  expect(JSON.stringify(db.select().from(settings).all())).not.toContain('sandi-panjang');
  expect(verifyPassword(db, 'sandi-panjang')).toBe(true);
  expect(verifyPassword(db, 'sandi-panjanG')).toBe(false);
  expect(verifyPassword(db, '')).toBe(false);
});

test('tanpa kata sandi tersimpan, tidak ada yang bisa masuk', () => {
  expect(verifyPassword(testDb(), '')).toBe(false);
});

test('sesi berlaku 30 hari dan token tidak disimpan apa adanya', () => {
  const db = testDb();
  const token = createSession(db, T0);
  expect(readSession(db, token, addDays(T0, 29))).toBe(true);
  expect(readSession(db, token, addDays(T0, 31))).toBe(false);
  expect(readSession(db, 'token-palsu', T0)).toBe(false);
  expect(JSON.stringify(db.select().from(sessions).all())).not.toContain(token);
});

test('ganti kata sandi env menghapus sesi lama, nilai yang sama tidak', () => {
  const db = testDb();
  syncAdminPassword(db, 'sandi-pertama');
  const token = createSession(db, T0);
  syncAdminPassword(db, 'sandi-pertama');
  expect(readSession(db, token, T0)).toBe(true);
  syncAdminPassword(db, 'sandi-kedua');
  expect(readSession(db, token, T0)).toBe(false);
  expect(verifyPassword(db, 'sandi-kedua')).toBe(true);
});

test('dikunci setelah 5 kali gagal dalam 15 menit', () => {
  const db = testDb();
  for (let i = 0; i < 5; i++) {
    expect(loginAllowed(db, '1.1.1.1', T0)).toBe(true);
    recordFailure(db, '1.1.1.1', T0);
  }
  expect(loginAllowed(db, '1.1.1.1', addMinutes(T0, 14))).toBe(false);
  expect(loginAllowed(db, '2.2.2.2', T0)).toBe(true);
  expect(loginAllowed(db, '1.1.1.1', addMinutes(T0, 16))).toBe(true);
});

test('30 kegagalan dari IP mana pun mengunci semua', () => {
  const db = testDb();
  for (let i = 0; i < 30; i++) recordFailure(db, `10.0.0.${i}`, T0);
  expect(loginAllowed(db, '9.9.9.9', addMinutes(T0, 1))).toBe(false);
  expect(loginAllowed(db, '9.9.9.9', addMinutes(T0, 16))).toBe(true);
});

test('perangkat yang pernah masuk tidak ikut terkunci oleh percobaan orang lain', () => {
  const db = testDb();
  syncAdminPassword(db, 'sandi-panjang');
  const token = deviceToken(db, 'rahasia');
  expect(isKnownDevice(db, 'rahasia', token)).toBe(true);
  for (const wrong of [undefined, '', 'karangan', `${token}x`]) expect(isKnownDevice(db, 'rahasia', wrong)).toBe(false);

  for (let i = 0; i < 30; i++) recordFailure(db, `10.0.0.${i}`, T0);
  expect(loginAllowed(db, 'perangkat', T0, true)).toBe(true);
  for (let i = 0; i < 5; i++) recordFailure(db, 'perangkat', T0);
  expect(loginAllowed(db, 'perangkat', T0, true)).toBe(false);

  syncAdminPassword(db, 'sandi-baru-sekali');
  expect(isKnownDevice(db, 'rahasia', token)).toBe(false);
});
