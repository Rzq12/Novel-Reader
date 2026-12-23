import { z } from 'zod';

const schema = z.object({
  DATA_DIR: z.string().min(1),
  APP_ORIGIN: z.url().transform((u) => new URL(u).origin),
  APP_SECRET: z.string().min(32, 'APP_SECRET minimal 32 karakter'),
  ADMIN_PASSWORD: z.string().min(8, 'ADMIN_PASSWORD minimal 8 karakter'),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Dibaca saat pertama dipakai, bukan saat build. Pesan galat tidak memuat nilainya. */
export function getEnv(): Env {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Environment belum lengkap. ${problems.join('; ')}`);
  }
  return (cached = result.data);
}
