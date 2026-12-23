import { defineConfig, devices } from '@playwright/test';

/** Tiap proyek punya server dan database sendiri, jadi semuanya bisa berjalan bersamaan. */
const phone = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
const PROJECTS = [
  { name: 'ponsel', port: 3101, spec: 'reading.spec.ts', use: phone },
  { name: 'laptop', port: 3102, spec: 'reading.spec.ts', use: { viewport: { width: 1280, height: 800 } } },
  { name: 'keadaan', port: 3103, spec: 'states.spec.ts', use: phone, seed: true },
];

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  workers: PROJECTS.length,
  // Tes dalam satu proyek berurutan karena memakai database yang sama.
  fullyParallel: false,
  timeout: 45_000,
  reporter: 'line',
  use: { locale: 'id-ID', timezoneId: 'Asia/Jakarta', trace: 'retain-on-failure' },
  projects: PROJECTS.map(({ name, port, spec, use }) => ({ name, testMatch: spec, use: { ...use, baseURL: `http://localhost:${port}` } })),
  webServer: PROJECTS.map(({ port, seed }) => ({
    command: 'node dist/e2e/app.mjs',
    url: `http://localhost:${port}/api/health`,
    env: { PORT: String(port), ...(seed && { SEED: '1' }) },
    timeout: 60_000,
  })),
});
