import { z } from 'zod';
import type { Db } from './db/client';
import { resumeLane } from './jobs/lanes';
import { releaseDeferred } from './jobs/queue';
import { saveSettings, type SettingsPatch } from './settings';

const whole = (min: number, max: number, message: string) =>
  z.string().trim().regex(/^\d+$/, message).transform(Number).pipe(z.number().min(min, message).max(max, message));
const model = z
  .string()
  .trim()
  .max(200, 'Nama model terlalu panjang.')
  .transform((v) => v || null);

const Form = z.object({
  baseUrl: z
    .string()
    .trim()
    .refine((v) => /^https?:\/\//i.test(v) && URL.canParse(v), 'Isi alamat lengkap yang diawali https:// atau http://.')
    .transform((v) => v.replace(/\/+$/, '')),
  apiKey: z.string().trim(),
  mainModel: model,
  backupModel: model,
  dailyLimit: whole(1, 1000, 'Isi angka 1 sampai 1000.'),
  windowSize: whole(0, 20, 'Isi angka 0 sampai 20.'),
  autoAll: z.preprocess((v) => v === 'on', z.boolean()),
  style: z.string().trim().min(1, 'Petunjuk gaya tidak boleh kosong.').max(5000, 'Maksimal 5.000 karakter.'),
});

export type SettingsErrors = Partial<Record<keyof z.infer<typeof Form>, string>>;

export function parseSettingsForm(form: FormData): { patch: SettingsPatch } | { errors: SettingsErrors } {
  const result = Form.safeParse(Object.fromEntries(form));
  if (!result.success) {
    const errors: SettingsErrors = {};
    for (const issue of result.error.issues) errors[issue.path[0] as keyof SettingsErrors] ??= issue.message;
    return { errors };
  }
  const { apiKey, ...patch } = result.data;
  return { patch: apiKey ? { ...patch, apiKey } : patch };
}

/** Menyimpan pengaturan dan melanjutkan terjemahan yang berhenti karena pengaturan lama. */
export function applySettings(db: Db, secret: string, patch: SettingsPatch): void {
  saveSettings(db, secret, patch);
  releaseDeferred(db, 'ai');
  resumeLane(db, 'ai');
}
