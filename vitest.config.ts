import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: [
      'tests/unit/**/*.test.ts',
      'tests/blocker/**/*.test.ts',
      'tests/downloads/**/*.test.ts',
      'tests/integration/**/*.test.ts',
      'tests/editor/**/*.test.ts',
      'tests/userscripts/**/*.test.ts',
      'tests/oneclick/**/*.test.ts',
      'tests/media/**/*.test.ts',
      'tests/modules/**/*.test.ts',
      'tests/powertools/**/*.test.ts',
      'tests/native-host/**/*.test.ts',
    ],
    environment: 'node',
    testTimeout: 15000,
    hookTimeout: 15000,
  },
});
