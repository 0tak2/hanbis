import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Configuration } from '../config.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AuthenticatedRequest } from './auth-request.js';
import { authSessionKey, AuthRedisStore } from './auth-redis.store.js';
import { AuthTokenService } from './auth-token.service.js';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  private readonly production: boolean;

  constructor(
    config: ConfigService<Configuration, true>,
    private readonly tokens: AuthTokenService,
    private readonly sessions: AuthRedisStore,
    private readonly users: UsersRepository,
  ) {
    this.production = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>() as AuthenticatedRequest;
    const authorization = request.headers.authorization;
    const match = typeof authorization === 'string' ? /^Bearer ([^\s]+)$/.exec(authorization) : null;
    if (!match) {
      throw new UnauthorizedException('인증이 필요합니다.');
    }
    let claims;
    try {
      claims = await this.tokens.verifyAccess(match[1]);
    } catch {
      throw new UnauthorizedException('인증이 필요합니다.');
    }
    let session;
    let user;
    try {
      session = await this.sessions.getSession(authSessionKey(claims.sessionId));
      user = await this.users.findById(BigInt(claims.userId));
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    if (!session || !user || user.withdrawnAt || (this.production && !user.emailVerifiedAt)
      || session.userId !== claims.userId || session.securityStamp !== claims.securityStamp
      || user.securityStamp !== claims.securityStamp) {
      throw new UnauthorizedException('인증이 필요합니다.');
    }
    request.auth = { userId: claims.userId, securityStamp: claims.securityStamp, sessionId: claims.sessionId };
    return true;
  }
}
