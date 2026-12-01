import { configurationSchema } from './config.js';

describe('환경 설정 검증', () =>
{
  it('기본 OG 폰트를 Pretendard로 설정한다', () =>
  {
    const config = configurationSchema.parse({ ...process.env, OG_FONT_FAMILY: undefined });
    expect(config.OG_FONT_FAMILY).toBe('Pretendard');
  });

  it('관리자 키와 CDN URL이 유효하지 않으면 시작을 거부한다', () =>
  {
    expect(() => configurationSchema.parse({ ...process.env, ADMIN_API_KEY: 'short' })).toThrow();
    expect(() => configurationSchema.parse({ ...process.env, CDN_BASE_URL: 'http://cdn.example.com' })).toThrow();
  });
});
