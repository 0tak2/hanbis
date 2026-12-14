import { createHash } from 'node:crypto';
import { ConflictException, HttpException, HttpStatus, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { AuthResult, AuthTokenPair } from '@hanbis/contracts/auth';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import type { UserRow } from '../database/schema.js';
import { UsersRepository } from '../users/users.repository.js';
import { serializeUser } from '../common/user-profile.js';
import { AuthRedisStore, authSessionKey } from './auth-redis.store.js';
import { AuthPasswordService } from './auth-password.service.js';
import { AuthTokenService } from './auth-token.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly drizzleDbProvider: DrizzleDbProvider,
    private readonly usersRepository: UsersRepository,
    private readonly authPasswordService: AuthPasswordService,
    private readonly authRedisStore: AuthRedisStore,
    private readonly authTokenService: AuthTokenService,
  ) {
  }

  async signup(input: { email: string; nickname: string; password: string }, ipAddress: string): Promise<AuthResult> {
    const email = this.normalizeEmail(input.email);
    await this.applyRateLimit({
      name: 'signup',
      email,
      ip: ipAddress,
      emailLimit: 5,
      emailTtlSeconds: 900,
      ipLimit: 20,
      ipTtlSeconds: 900,
    });
    const passwordHash = await this.authPasswordService.hash(input.password);
    let user: UserRow;
    try {
      user = await this.drizzleDbProvider.withTransaction(async () => {
        if (await this.usersRepository.findByEmail(email, true)) {
          throw new ConflictException('해당 이메일로 가입할 수 없습니다.');
        }
        return this.usersRepository.create({
          email,
          nickname: input.nickname.normalize('NFC').trim(),
          passwordHash,
        });
      });
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('해당 이메일로 가입할 수 없습니다.');
      }
      throw error;
    }
    return this.createAuthResult(user);
  }

  async login(emailInput: string, password: string, ipAddress: string): Promise<AuthResult> {
    const email = this.normalizeEmail(emailInput);
    await this.applyRateLimit({
      name: 'login',
      email,
      ip: ipAddress,
      emailLimit: 10,
      emailTtlSeconds: 900,
      ipLimit: 30,
      ipTtlSeconds: 900,
    });
    const user = await this.usersRepository.findByEmail(email);
    const valid = user && !user.withdrawnAt
      ? await this.authPasswordService.verify(user.passwordHash, password)
      : false;
    if (!user || user.withdrawnAt || !valid) {
      throw new UnauthorizedException('이메일 또는 비밀번호를 확인해 주세요.');
    }
    const newPasswordHash = this.authPasswordService.needsRehash(user.passwordHash) ? await this.authPasswordService.hash(password) : null;
    const current = await this.drizzleDbProvider.withTransaction(async () => {
      const locked = await this.usersRepository.findById(user.id, true);
      if (!locked || locked.withdrawnAt
        || locked.securityStamp !== user.securityStamp || locked.passwordHash !== user.passwordHash) {
        throw new UnauthorizedException('이메일 또는 비밀번호를 확인해 주세요.');
      }
      if (newPasswordHash) {
        await this.usersRepository.rehashPasswordIfUnchanged({
          id: user.id,
          expectedSecurityStamp: user.securityStamp,
          expectedPasswordHash: user.passwordHash,
          newPasswordHash,
        });
      }
      return locked;
    });
    return this.createAuthResult(current);
  }

  async refresh(refreshToken: string): Promise<AuthTokenPair> {
    let claims;
    try {
      claims = await this.authTokenService.verifyRefresh(refreshToken);
    } catch {
      throw new UnauthorizedException('인증 갱신이 필요합니다.');
    }
    const sessionKey = authSessionKey(claims.sessionId);
    let user: UserRow | undefined;
    let session;
    try {
      user = await this.usersRepository.findById(BigInt(claims.userId));
      session = await this.authRedisStore.getSession(sessionKey);
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    if (!user || user.withdrawnAt || user.securityStamp !== claims.securityStamp
      || !session || session.userId !== claims.userId || session.securityStamp !== claims.securityStamp || session.expiresAt !== claims.expiresAt) {
      throw new UnauthorizedException('인증 갱신이 필요합니다.');
    }
    const nextJti = this.authTokenService.newTokenId();
    let rotation;
    try {
      rotation = await this.authRedisStore.rotateSession(sessionKey, claims.jti, nextJti);
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    if (rotation !== 'rotated') {
      throw new UnauthorizedException('인증 갱신이 필요합니다.');
    }
    try {
      return await this.createTokenPair({
        user,
        sessionId: claims.sessionId,
        refreshJti: nextJti,
        refreshExpiresAt: claims.expiresAt,
      });
    } catch {
      await this.authRedisStore.deleteSession(sessionKey).catch(() => undefined);
      throw new ServiceUnavailableException('인증 토큰을 발급할 수 없습니다.');
    }
  }

  async logout(sessionId: string): Promise<void> {
    try {
      await this.authRedisStore.deleteSession(authSessionKey(sessionId));
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
  }

  private async createAuthResult(user: UserRow): Promise<AuthResult> {
    const now = Date.now();
    const sessionId = this.authTokenService.newSessionId();
    const refreshJti = this.authTokenService.newTokenId();
    const expiresAt = Math.floor((now + 7 * 24 * 60 * 60_000) / 1000) * 1000;
    try {
      await this.authRedisStore.createSession(authSessionKey(sessionId), {
        userId: user.id.toString(), securityStamp: user.securityStamp, refreshJti, expiresAt,
      });
      const tokens = await this.createTokenPair({
        user,
        sessionId,
        refreshJti,
        refreshExpiresAt: expiresAt,
        now,
      });
      return { user: serializeUser(user), tokens };
    } catch {
      await this.authRedisStore.deleteSession(authSessionKey(sessionId)).catch(() => undefined);
      throw new ServiceUnavailableException('인증 토큰을 발급할 수 없습니다.');
    }
  }

  private async createTokenPair({ user, sessionId, refreshJti, refreshExpiresAt, now = Date.now() }: {
    user: UserRow;
    sessionId: string;
    refreshJti: string;
    refreshExpiresAt: number;
    now?: number;
  }): Promise<AuthTokenPair> {
    const accessJti = this.authTokenService.newTokenId();
    const [access, refresh] = await Promise.all([
      this.authTokenService.signAccess({
        identity: user,
        sessionId,
        jti: accessJti,
        now,
      }),
      this.authTokenService.signRefresh({
        identity: user,
        sessionId,
        jti: refreshJti,
        expiresAt: refreshExpiresAt,
        now,
      }),
    ]);
    return {
      accessToken: access.token,
      refreshToken: refresh.token,
      accessTokenExpiresAt: new Date(access.expiresAt).toISOString(),
      refreshTokenExpiresAt: new Date(refresh.expiresAt).toISOString(),
    };
  }

  private async applyRateLimit({ name, email, ip, emailLimit, emailTtlSeconds, ipLimit, ipTtlSeconds }: {
    name: string;
    email: string;
    ip: string;
    emailLimit: number;
    emailTtlSeconds: number;
    ipLimit: number;
    ipTtlSeconds: number;
  }) {
    try {
      await this.authRedisStore.incrementLimit(`auth:limit:${name}:email:${this.hashKey(email)}`, emailTtlSeconds, emailLimit);
      await this.authRedisStore.incrementLimit(`auth:limit:${name}:ip:${this.hashKey(ip || 'unknown')}`, ipTtlSeconds, ipLimit);
    } catch (error) {
      if (error instanceof Error && error.message === 'RATE_LIMIT') {
        throw new HttpException('요청 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
      }
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private hashKey(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private isUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) {
      return false;
    }
    if ('code' in error && error.code === '23505') {
      return true;
    }
    if ('cause' in error) {
      return this.isUniqueViolation(error.cause);
    }
    return false;
  }
}
