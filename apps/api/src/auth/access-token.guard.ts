import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { UsersRepository } from '../users/users.repository.js';
import type { AuthenticatedRequest } from './auth-request.js';
import { authSessionKey, AuthRedisStore } from './auth-redis.store.js';
import { AuthTokenService } from './auth-token.service.js';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly authTokenService: AuthTokenService,
    private readonly authRedisStore: AuthRedisStore,
    private readonly usersRepository: UsersRepository,
  ) {
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>() as AuthenticatedRequest;
    const authorization = request.headers.authorization;
    const match = typeof authorization === 'string' ? /^Bearer ([^\s]+)$/.exec(authorization) : null;
    if (!match) {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
    let claims;
    try {
      claims = await this.authTokenService.verifyAccess(match[1]);
    } catch {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
    let session;
    let user;
    try {
      session = await this.authRedisStore.getSession(authSessionKey(claims.sessionId));
      user = await this.usersRepository.findById(BigInt(claims.userId));
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (!session || !user || user.withdrawnAt || !user.emailVerifiedAt
      || session.userId !== claims.userId || session.securityStamp !== claims.securityStamp
      || user.securityStamp !== claims.securityStamp) {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
    request.auth = { userId: claims.userId, securityStamp: claims.securityStamp, sessionId: claims.sessionId };
    return true;
  }
}
