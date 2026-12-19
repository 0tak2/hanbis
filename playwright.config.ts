import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './apps/web/test', workers: 1,
  use: { baseURL: 'http://127.0.0.1:3301' },
  webServer: {
    command: 'pnpm --filter @hanbis/web build && pnpm --filter @hanbis/web start --port 3301',
    url: 'http://127.0.0.1:3301/opengraph-image',
    env: { API_INTERNAL_URL: 'http://127.0.0.1:4411', NEXT_PUBLIC_API_URL: 'http://127.0.0.1:4411', SITE_URL: 'https://hanbis.example.com' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
