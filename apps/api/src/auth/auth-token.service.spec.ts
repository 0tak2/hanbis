import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';
import { AuthTokenService } from './auth-token.service.js';

describe('AuthTokenService', () => {
  const config = new ConfigService<Configuration, true>({
    AUTH_ACCESS_TOKEN_SECRET: 'test-access-token-secret-that-is-at-least-32-characters',
    AUTH_REFRESH_TOKEN_SECRET: 'test-refresh-token-secret-that-is-at-least-32-characters',
    AUTH_ISSUER: 'hanbis-test',
    AUTH_AUDIENCE: 'hanbis-test-client',
  });
  const service = new AuthTokenService(config);
  const identity = { id: 42n, securityStamp: 3 };

  it('서명된 access token에서 사용자·세션·보안 스탬프 클레임을 검증한다', async () => {
    const sessionId = service.newSessionId();
    const tokenId = service.newTokenId();
    const { token } = await service.signAccess({
      identity,
      sessionId,
      jti: tokenId,
      now: Date.now(),
    });
    await expect(service.verifyAccess(token)).resolves.toMatchObject({
      userId: '42',
      securityStamp: 3,
      sessionId,
      jti: tokenId,
    });
    await expect(service.verifyRefresh(token)).rejects.toThrow();
  });

  it('refresh token은 발급한 절대 만료 시각과 refresh discriminator를 검증한다', async () => {
    const sessionId = service.newSessionId();
    const tokenId = service.newTokenId();
    const expiresAt = Math.floor((Date.now() + 7 * 24 * 60 * 60_000) / 1000) * 1000;
    const { token } = await service.signRefresh({
      identity,
      sessionId,
      jti: tokenId,
      expiresAt,
      now: Date.now(),
    });
    await expect(service.verifyRefresh(token)).resolves.toMatchObject({
      userId: '42',
      securityStamp: 3,
      sessionId,
      jti: tokenId,
      expiresAt,
    });
    await expect(service.verifyAccess(token)).rejects.toThrow();
  });
});
