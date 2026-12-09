import { defineConfig } from '@playwright/test';

// UI-only smoke tests remain runnable on browser builds without extension support.
export default defineConfig({
  testDir: './tests/ui',
  workers: 1,
  use: {
    browserName: 'chromium',
    headless: true,
    baseURL: 'http://127.0.0.1:5175',
    launchOptions: process.env.PAGEFORGE_CHROMIUM_PATH
      ? { executablePath: process.env.PAGEFORGE_CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command: 'npm run dev -- --port 5175 --strictPort',
    url: 'http://127.0.0.1:5175/options.html',
    reuseExistingServer: !process.env.CI,
  },
});
