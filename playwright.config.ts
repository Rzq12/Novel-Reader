import { defineConfig, devices } from '@playwright/test';
import { FAKE_NOW } from './tests/e2e/constants';

/** Tiap proyek punya server dan database sendiri, jadi semuanya bisa berjalan bersamaan. */
const phone = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
const laptop = { viewport: { width: 1280, height: 800 } };
const gallery = { SEED: 'galeri', FAKE_NOW };
const PROJECTS: { name: string; port: number; spec: string; use: object; env?: Record<string, string> }[] = [
  { name: 'ponsel', port: 3101, spec: 'reading.spec.ts', use: phone },
  { name: 'laptop', port: 3102, spec: 'reading.spec.ts', use: laptop },
  { name: 'keadaan', port: 3103, spec: 'states.spec.ts', use: phone, env: { SEED: 'keadaan' } },
  { name: 'galeri', port: 3104, spec: 'gallery.spec.ts', use: laptop, env: gallery },
  { name: 'galeri-ponsel', port: 3105, spec: 'gallery.spec.ts', use: phone, env: gallery },
  { name: 'kelola', port: 3106, spec: 'admin.spec.ts', use: laptop, env: gallery },
];
/** PROYEK=galeri,kelola hanya menyalakan server untuk proyek itu. */
const wanted = process.env.PROYEK ? process.env.PROYEK.split(',') : null;
const chosen = PROJECTS.filter(({ name }) => !wanted || wanted.includes(name));

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  workers: Number(process.env.PEKERJA || 4),
  // Tes dalam satu proyek berurutan karena memakai database yang sama.
  fullyParallel: false,
  timeout: 45_000,
  reporter: 'line',
  // Gambar acuan dibuat di container Playwright. Perbarui dengan: ./e2e --update-snapshots
  snapshotPathTemplate: 'tests/e2e/gambar/{projectName}/{arg}{ext}',
  // Folder bersama di Windows membuat pemuatan pertama lambat, misalnya pustaka gambar saat unggahan pertama.
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.005, animations: 'disabled' } },
  use: { locale: 'id-ID', timezoneId: 'Asia/Jakarta', trace: 'retain-on-failure' },
  projects: chosen.map(({ name, port, spec, use }) => ({ name, testMatch: spec, use: { ...use, baseURL: `http://localhost:${port}` } })),
  webServer: chosen.map(({ port, env }) => ({
    command: 'node dist/e2e/app.mjs',
    url: `http://localhost:${port}/api/health`,
    env: { PORT: String(port), ...env },
    timeout: 60_000,
  })),
});
