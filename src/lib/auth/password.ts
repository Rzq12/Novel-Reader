import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const derive = (password: string, salt: Buffer) =>
  scryptSync(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString('base64url')}.${derive(password, salt).toString('base64url')}`;
}

const NOBODY = hashPassword(randomBytes(16).toString('hex'));

/** Hash yang kosong tetap dihitung, supaya lama jawabannya tidak menunjukkan akun mana yang ada. */
export function passwordMatches(stored: string | null | undefined, password: string): boolean {
  const [salt, hash] = (stored || NOBODY).split('.').map((p) => Buffer.from(p, 'base64url'));
  if (!salt?.length || hash?.length !== 32) return false;
  return timingSafeEqual(derive(password, salt), hash) && Boolean(stored);
}
