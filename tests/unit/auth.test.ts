import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import { deviceToken, isKnownDevice } from '@/lib/auth/device';
import { createSession, endSession, readSession } from '@/lib/auth/session';
import { loginAllowed, recordAttempt } from '@/lib/auth/throttle';
import {
  changePassword,
  checkLogin,
  OWNER_ID,
  RegisterForm,
  registerUser,
  registrationOpen,
  setAccess,
  setRegistration,
  syncAdminPassword,
  updateProfile,
} from '@/lib/auth/users';
import type { Db } from '@/lib/db/client';
import { sessions, settings, users } from '@/lib/db/schema';
import { addDays, addMinutes, seedUser, T0, testDb } from '../helpers/db';

let db: Db;
beforeEach(() => void (db = testDb()));

const register = (username: string, email = '') =>
  registerUser(db, RegisterForm.parse({ username, displayName: 'Pembaca', email, password: 'sandi-pembaca' }), T0);

test('kata sandi disimpan sebagai hash', () => {
  syncAdminPassword(db, 'sandi-panjang');
  register('dewi');
  const stored = JSON.stringify([db.select().from(settings).all(), db.select().from(users).all()]);
  expect(stored).not.toContain('sandi-panjang');
  expect(stored).not.toContain('sandi-pembaca');
  expect(checkLogin(db, 'admin', 'sandi-panjang')).toEqual({ id: OWNER_ID });
  expect(checkLogin(db, 'admin', 'sandi-panjanG')).toBeNull();
  expect(checkLogin(db, 'admin', '')).toBeNull();
});

test('akun tanpa kata sandi dan akun yang tidak ada tidak bisa masuk', () => {
  expect(checkLogin(db, 'admin', '')).toBeNull();
  expect(checkLogin(db, 'siapa', 'sandi')).toBeNull();
});

test('pendaftaran tertutup sampai admin membukanya', () => {
  expect(registrationOpen(db)).toBe(false);
  setRegistration(db, true);
  expect(registrationOpen(db)).toBe(true);
  setRegistration(db, false);
  expect(registrationOpen(db)).toBe(false);
});

test('mendaftar: selalu menjadi pembaca biasa, dan bisa masuk dengan nama atau email', () => {
  const input = { username: 'Dewi_R', displayName: ' Dewi ', email: 'Dewi@Contoh.id', password: 'sandi-pembaca', role: 'admin' };
  const { id } = registerUser(db, RegisterForm.parse(input), T0) as { id: number };
  expect(db.select().from(users).where(eq(users.id, id)).get()).toMatchObject({
    username: 'dewi_r',
    email: 'dewi@contoh.id',
    displayName: 'Dewi',
    role: 'pembaca',
  });
  expect(checkLogin(db, ' DEWI_R ', 'sandi-pembaca')).toEqual({ id });
  expect(checkLogin(db, 'dewi@contoh.id', 'sandi-pembaca')).toEqual({ id });
});

test('nama pengguna dan email tidak boleh ganda, tetapi email boleh kosong berkali-kali', () => {
  register('dewi', 'dewi@contoh.id');
  expect(register('DEWI')).toEqual({ errors: { username: expect.any(String) } });
  expect(register('lain', 'dewi@contoh.id')).toEqual({ errors: { email: expect.any(String) } });
  expect(register('satu')).toHaveProperty('id');
  expect(register('dua')).toHaveProperty('id');
});

test.each([
  ['ab', 'sandi-pembaca', ''],
  ['spasi di sini', 'sandi-pembaca', ''],
  ['<script>', 'sandi-pembaca', ''],
  ['dewi', 'pendek', ''],
  ['dewi', 'sandi-pembaca', 'bukan-email'],
])('isian pendaftaran %s ditolak', (username, password, email) =>
  expect(RegisterForm.safeParse({ username, displayName: 'x', email, password }).success).toBe(false));

test('sesi berlaku 30 hari dan token tidak disimpan apa adanya', () => {
  const token = createSession(db, OWNER_ID, T0);
  expect(readSession(db, token, addDays(T0, 29))).toMatchObject({ id: OWNER_ID, username: 'admin', role: 'admin' });
  expect(readSession(db, token, addDays(T0, 31))).toBeNull();
  expect(readSession(db, 'token-palsu', T0)).toBeNull();
  expect(JSON.stringify(db.select().from(sessions).all())).not.toContain(token);
  endSession(db, token);
  expect(readSession(db, token, T0)).toBeNull();
});

test('ganti kata sandi env menghapus sesi pemilik saja, nilai yang sama tidak', () => {
  const reader = seedUser(db);
  syncAdminPassword(db, 'sandi-pertama');
  const [mine, theirs] = [createSession(db, OWNER_ID, T0), createSession(db, reader.id, T0)];
  syncAdminPassword(db, 'sandi-pertama');
  expect(readSession(db, mine, T0)).not.toBeNull();
  syncAdminPassword(db, 'sandi-kedua');
  expect(readSession(db, mine, T0)).toBeNull();
  expect(readSession(db, theirs, T0)).not.toBeNull();
  expect(checkLogin(db, 'admin', 'sandi-kedua')).not.toBeNull();
});

test('kata sandi yang diganti lewat Pengaturan tidak ditimpa saat aplikasi menyala ulang', () => {
  syncAdminPassword(db, 'sandi-env-lama');
  const token = createSession(db, OWNER_ID, T0);
  expect(changePassword(db, OWNER_ID, { current: 'salah', password: 'sandi-pilihan' })).toHaveProperty('current');
  expect(changePassword(db, OWNER_ID, { current: 'sandi-env-lama', password: 'sandi-pilihan' })).toBeNull();
  expect(readSession(db, token, T0)).toBeNull();
  syncAdminPassword(db, 'sandi-env-lama');
  expect(checkLogin(db, 'admin', 'sandi-pilihan')).not.toBeNull();
});

test('akun yang dinonaktifkan langsung keluar, dan pemilik tidak bisa diturunkan', () => {
  const { id } = register('dewi') as { id: number };
  const token = createSession(db, id, T0);
  expect(setAccess(db, id, { role: 'admin' }, T0)).toBe(true);
  expect(readSession(db, token, T0)?.role).toBe('admin');
  setAccess(db, id, { disabled: true }, T0);
  expect(readSession(db, token, T0)).toBeNull();
  expect(checkLogin(db, 'dewi', 'sandi-pembaca')).toBeNull();
  expect(setAccess(db, OWNER_ID, { role: 'pembaca' }, T0)).toBe(false);
  expect(setAccess(db, OWNER_ID, { disabled: true }, T0)).toBe(false);
});

test('profil diubah tanpa memakai email orang lain', () => {
  const { id } = register('dewi', 'dewi@contoh.id') as { id: number };
  register('budi', 'budi@contoh.id');
  expect(updateProfile(db, id, { displayName: 'Dewi R', email: 'budi@contoh.id' })).toHaveProperty('email');
  expect(updateProfile(db, id, { displayName: 'Dewi R', email: 'dewi@contoh.id' })).toBeNull();
  expect(db.select().from(users).where(eq(users.id, id)).get()!.displayName).toBe('Dewi R');
});

test('dikunci setelah 5 kali gagal dalam 15 menit', () => {
  for (let i = 0; i < 5; i++) {
    expect(loginAllowed(db, '1.1.1.1', T0)).toBe(true);
    recordAttempt(db, '1.1.1.1', T0);
  }
  expect(loginAllowed(db, '1.1.1.1', addMinutes(T0, 14))).toBe(false);
  expect(loginAllowed(db, '2.2.2.2', T0)).toBe(true);
  expect(loginAllowed(db, '1.1.1.1', addMinutes(T0, 16))).toBe(true);
});

test('30 kegagalan dari IP mana pun mengunci semua, tetapi pendaftaran dihitung terpisah', () => {
  for (let i = 0; i < 30; i++) recordAttempt(db, `10.0.0.${i}`, T0);
  expect(loginAllowed(db, '9.9.9.9', addMinutes(T0, 1))).toBe(false);
  expect(loginAllowed(db, '9.9.9.9', addMinutes(T0, 16))).toBe(true);
  expect(loginAllowed(db, '9.9.9.9', addMinutes(T0, 1), false, 'daftar')).toBe(true);
  for (let i = 0; i < 5; i++) recordAttempt(db, '9.9.9.9', T0, 'daftar');
  expect(loginAllowed(db, '9.9.9.9', addMinutes(T0, 30), false, 'daftar')).toBe(false);
});

test('perangkat yang pernah masuk tidak ikut terkunci oleh percobaan orang lain', () => {
  syncAdminPassword(db, 'sandi-panjang');
  const token = deviceToken(db, 'rahasia', OWNER_ID);
  expect(isKnownDevice(db, 'rahasia', token)).toBe(true);
  const other = seedUser(db);
  for (const wrong of [undefined, '', 'karangan', `${token}x`, token.replace(/^1\./, `${other.id}.`), '99.abc'])
    expect(isKnownDevice(db, 'rahasia', wrong)).toBe(false);

  for (let i = 0; i < 30; i++) recordAttempt(db, `10.0.0.${i}`, T0);
  expect(loginAllowed(db, 'perangkat', T0, true)).toBe(true);
  for (let i = 0; i < 5; i++) recordAttempt(db, 'perangkat', T0);
  expect(loginAllowed(db, 'perangkat', T0, true)).toBe(false);

  syncAdminPassword(db, 'sandi-baru-sekali');
  expect(isKnownDevice(db, 'rahasia', token)).toBe(false);
});
