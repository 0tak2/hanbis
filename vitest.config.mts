import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['apps/api/test/**/*.test.ts'],
    setupFiles: ['apps/api/test/setup.ts'],
    testTimeout: 30_000, hookTimeout: 30_000,
  },
});
