import { and, asc, count, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { writeTx, type Db } from '../db/client';
import { readingProgress, sessions, users, type Role } from '../db/schema';
import { readSetting, writeSetting } from '../settings';
import { hashPassword, passwordMatches } from './password';

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  role: Role;
}

/** Akun yang dibuat oleh migrasi. Kata sandi awalnya diisi lewat ADMIN_PASSWORD. */
export const OWNER_ID = 1;
const ENV_HASH = 'adminPasswordHash';
const REGISTRATION = 'registrationOpen';

/**
 * Menyamakan akun pemilik dengan ADMIN_PASSWORD, hanya kalau nilai di environment memang berganti.
 * Kata sandi yang diganti lewat halaman Pengaturan tidak ditimpa saat aplikasi menyala ulang.
 */
export function syncAdminPassword(db: Db, password: string): void {
  const owner = db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, OWNER_ID)).get();
  if (owner?.hash && passwordMatches(readSetting(db, ENV_HASH), password)) return;
  const hash = hashPassword(password);
  writeTx(db, () => {
    writeSetting(db, ENV_HASH, hash);
    db.update(users).set({ passwordHash: hash, role: 'admin', disabledAt: null }).where(eq(users.id, OWNER_ID)).run();
    db.delete(sessions).where(eq(sessions.userId, OWNER_ID)).run();
  });
}

/** Mencari akun dari nama pengguna atau email, lalu memeriksa kata sandinya. */
export function checkLogin(db: Db, name: string, password: string): { id: number } | null {
  const key = name.trim().toLowerCase();
  const user = db
    .select({ id: users.id, hash: users.passwordHash })
    .from(users)
    .where(and(or(eq(users.username, key), eq(users.email, key)), isNull(users.disabledAt)))
    .get();
  return passwordMatches(user?.hash, password) ? { id: user!.id } : null;
}

export const passwordHashOf = (db: Db, userId: number): string | null =>
  db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).get()?.hash ?? null;

/** Tertutup sampai admin membukanya, supaya situs yang baru menyala tidak menerima akun dari siapa pun. */
export const registrationOpen = (db: Db): boolean => readSetting(db, REGISTRATION) === '1';
export const setRegistration = (db: Db, open: boolean): void => writeSetting(db, REGISTRATION, open ? '1' : '0');

const displayName = z.string().trim().min(1, 'Nama tampilan tidak boleh kosong.').max(60, 'Maksimal 60 karakter.');
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, 'Email terlalu panjang.')
  .refine((v) => v === '' || z.email().safeParse(v).success, 'Tulis alamat email yang lengkap.')
  .transform((v) => v || null);
const password = z.string().min(8, 'Minimal 8 karakter.').max(200, 'Maksimal 200 karakter.');

export const RegisterForm = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_.-]{2,29}$/, 'Pakai 3 sampai 30 huruf kecil, angka, titik, atau garis.'),
  displayName,
  email,
  password,
});
export const ProfileForm = z.object({ displayName, email });
export const PasswordForm = z.object({ current: z.string(), password });

export type FieldErrors = Record<string, string>;
export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? '')] ??= issue.message;
  return errors;
}

export function registerUser(db: Db, input: z.output<typeof RegisterForm>, now: Date): { id: number } | { errors: FieldErrors } {
  const passwordHash = hashPassword(input.password);
  return writeTx(db, () => {
    const errors = taken(db, input, 0);
    if (errors) return { errors };
    return db
      .insert(users)
      .values({ username: input.username, displayName: input.displayName, email: input.email, passwordHash, createdAt: now.getTime() })
      .returning({ id: users.id })
      .get();
  });
}

function taken(db: Db, input: { username?: string; email: string | null }, except: number): FieldErrors | null {
  const used = (where: ReturnType<typeof eq>) =>
    db.select({ id: users.id }).from(users).where(and(where, ne(users.id, except))).get() !== undefined;
  if (input.username && used(eq(users.username, input.username))) return { username: 'Nama pengguna ini sudah dipakai.' };
  if (input.email && used(eq(users.email, input.email))) return { email: 'Email ini sudah dipakai akun lain.' };
  return null;
}

export function updateProfile(db: Db, userId: number, input: z.output<typeof ProfileForm>): FieldErrors | null {
  return writeTx(db, () => {
    const errors = taken(db, input, userId);
    if (!errors) db.update(users).set(input).where(eq(users.id, userId)).run();
    return errors;
  });
}

/** Mengganti kata sandi dan mengeluarkan perangkat lain. */
export function changePassword(db: Db, userId: number, input: z.output<typeof PasswordForm>): FieldErrors | null {
  if (!passwordMatches(passwordHashOf(db, userId), input.current)) return { current: 'Kata sandi saat ini salah.' };
  const passwordHash = hashPassword(input.password);
  writeTx(db, () => {
    db.update(users).set({ passwordHash }).where(eq(users.id, userId)).run();
    db.delete(sessions).where(eq(sessions.userId, userId)).run();
  });
  return null;
}

export interface UserRow extends SessionUser {
  disabled: boolean;
  createdAt: number;
  reading: number;
}

export const listUsers = (db: Db): UserRow[] =>
  db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      disabled: sql<number>`${users.disabledAt} is not null`,
      createdAt: users.createdAt,
      reading: count(readingProgress.novelId),
    })
    .from(users)
    .leftJoin(readingProgress, eq(readingProgress.userId, users.id))
    .groupBy(users.id)
    .orderBy(asc(users.id))
    .all()
    .map((row) => ({ ...row, disabled: row.disabled === 1 }));

/** Akun pemilik tidak bisa diturunkan atau dinonaktifkan, supaya selalu ada admin. */
export function setAccess(db: Db, userId: number, patch: { role?: Role; disabled?: boolean }, now: Date): boolean {
  if (userId === OWNER_ID) return false;
  return writeTx(db, () => {
    const { changes } = db
      .update(users)
      .set({
        ...(patch.role && { role: patch.role }),
        ...(patch.disabled !== undefined && { disabledAt: patch.disabled ? now.getTime() : null }),
      })
      .where(eq(users.id, userId))
      .run();
    if (patch.disabled) db.delete(sessions).where(eq(sessions.userId, userId)).run();
    return changes > 0;
  });
}
