import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { currentUser } from './auth/guard';
import { getDb, type Db } from './db/client';
import { userPreferences } from './db/schema';
import { cleanPrefs, PREFS_COOKIE, readPrefs, type Prefs } from './prefs';

export function loadPrefs(db: Db, userId: number): Prefs | null {
  const row = db.select({ value: userPreferences.value }).from(userPreferences).where(eq(userPreferences.userId, userId)).get();
  return row ? cleanPrefs(row.value) : null;
}

export function storePrefs(db: Db, userId: number, raw: Record<string, unknown>): Prefs {
  const value = cleanPrefs({ ...loadPrefs(db, userId), ...raw });
  const saved = { value: { ...value }, updatedAt: Date.now() };
  db.insert(userPreferences)
    .values({ userId, ...saved })
    .onConflictDoUpdate({ target: userPreferences.userId, set: saved })
    .run();
  return value;
}

/** Pengaturan akun yang sedang masuk. Sebelum masuk, atau kalau belum pernah disimpan, dipakai salinan di cookie. */
export const currentPrefs = cache(async (): Promise<Prefs> => {
  const user = await currentUser();
  const saved = user && loadPrefs(getDb(), user.id);
  return saved ?? readPrefs((await cookies()).get(PREFS_COOKIE)?.value);
});
