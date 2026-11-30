import { defineConfig, devices } from '@playwright/test';

// The Pages workflow builds with VITE_BASE=/<repo>/, so the preview server (and these tests) live under that path.
const base = (process.env.VITE_BASE ?? '/').replace(/\/?$/, '/');
const port = 4173;
const url = `http://localhost:${port}${base}`;

/**
 * End-to-end tests run against the PRODUCTION build (`npm run build`), served by `vite preview`, so they also exercise
 * the Content-Security-Policy. Anthropic and Gemini are mocked in the tests; nothing here calls a real API or needs a key.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: url,
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'],
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  // The app follows the system colour scheme, so everything runs in both.
  projects: [
    { name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
    { name: 'light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
  ],
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
