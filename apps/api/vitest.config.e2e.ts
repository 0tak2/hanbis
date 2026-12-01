import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    setupFiles: ['./test/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 180_000,
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
