import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    setupFiles: ['./test/setup.ts'],
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
  },
});
