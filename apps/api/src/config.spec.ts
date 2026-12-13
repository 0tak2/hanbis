import { configurationSchema } from './config.js';

const validConfig = {
  DATABASE_URL: 'postgresql://localhost/hanbis',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_ACCESS_TOKEN_SECRET: 'a'.repeat(32),
  AUTH_REFRESH_TOKEN_SECRET: 'b'.repeat(32),
  AUTH_ISSUER: 'https://api.example.com',
  AUTH_AUDIENCE: 'hanbis-web',
  RESEND_API_KEY: 're_test',
  EMAIL_FROM: 'hanbis <no-reply@example.com>',
  SITE_URL: 'https://example.com',
  ADMIN_API_KEY: 'd'.repeat(32),
  R2_ACCOUNT_ID: 'account',
  R2_ACCESS_KEY_ID: 'access',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'bucket',
  CDN_BASE_URL: 'https://cdn.example.com',
};

describe('환경 설정 검증', () => {
  it('기본 OG 폰트를 Pretendard로 설정한다', () => {
    const config = configurationSchema.parse({ ...validConfig, OG_FONT_FAMILY: undefined });
    expect(config.OG_FONT_FAMILY).toBe('Pretendard');
  });

  it('관리자 키와 CDN URL이 유효하지 않으면 시작을 거부한다', () => {
    expect(() => configurationSchema.parse({ ...validConfig, ADMIN_API_KEY: 'short' })).toThrow();
    expect(() => configurationSchema.parse({ ...validConfig, CDN_BASE_URL: 'http://cdn.example.com' })).toThrow();
  });

  it('인증 키를 분리하고 SITE_URL을 정확한 origin으로 제한한다', () => {
    expect(() => configurationSchema.parse({ ...validConfig, AUTH_REFRESH_TOKEN_SECRET: validConfig.AUTH_ACCESS_TOKEN_SECRET })).toThrow();
    expect(() => configurationSchema.parse({ ...validConfig, SITE_URL: 'https://example.com/path' })).toThrow();
    expect(() => configurationSchema.parse({ ...validConfig, SITE_URL: 'http://example.com' })).toThrow();
    expect(() => configurationSchema.parse({ ...validConfig, SITE_URL: 'ftp://localhost:3000' })).toThrow();
  });
});
