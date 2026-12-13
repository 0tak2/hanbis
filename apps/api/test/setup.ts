process.env.DATABASE_URL =
  'postgresql://hanbis:hanbis-local@127.0.0.1:5432/hanbis_test';
process.env.REDIS_URL = 'redis://127.0.0.1:6379';
process.env.AUTH_ACCESS_TOKEN_SECRET =
  'test-access-token-secret-that-is-at-least-32-characters';
process.env.AUTH_REFRESH_TOKEN_SECRET =
  'test-refresh-token-secret-that-is-at-least-32-characters';
process.env.AUTH_ISSUER = 'hanbis-test';
process.env.AUTH_AUDIENCE = 'hanbis-test-client';
process.env.RESEND_API_KEY = 're_test_key';
process.env.EMAIL_FROM = 'hanbis <test@example.com>';
process.env.SITE_URL = 'http://localhost:3000';
process.env.ADMIN_API_KEY = 'test-admin-key-that-is-at-least-32-characters';
process.env.R2_ACCOUNT_ID = 'test-account';
process.env.R2_ACCESS_KEY_ID = 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret';
process.env.R2_BUCKET = 'test-bucket';
process.env.CDN_BASE_URL = 'https://cdn.example.com';
process.env.OG_FONT_FAMILY = 'Pretendard';
