import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser-engine',
  workers: 1,
  timeout: 120000,
  reporter: [['list']],
  use: {
    browserName: 'chromium',
    headless: true,
    baseURL: 'http://127.0.0.1:5176',
    launchOptions: process.env.PAGEFORGE_CHROMIUM_PATH
      ? { executablePath: process.env.PAGEFORGE_CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command: 'node --import tsx tests/fixtures/browser-server.ts',
    url: 'http://127.0.0.1:5176/tests/fixtures/engine.html',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
