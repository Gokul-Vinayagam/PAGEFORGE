import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  webServer: [
    {
      command: 'npm run fixtures',
      url: 'http://127.0.0.1:4179',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run fixtures:range',
      url: 'http://127.0.0.1:4180/health',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
