import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthResult, AuthTokenPair } from '@hanbis/contracts/auth';
import type { Configuration } from '../config.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import type { UserRow } from '../database/schema.js';
import { UsersRepository } from '../users/users.repository.js';
import { serializeUser } from '../common/user-profile.js';
import { AuthRedisStore, authSessionKey, type VerificationGrant } from './auth-redis.store.js';
import { AuthEmailService } from './auth-email.service.js';
import { AuthPasswordService } from './auth-password.service.js';
import { AuthTokenService } from './auth-token.service.js';

@Injectable()
export class AuthService {
  private readonly challengeSecret: Uint8Array;

  constructor(
    config: ConfigService<Configuration, true>,
    private readonly database: DrizzleDbProvider,
    private readonly users: UsersRepository,
    private readonly passwords: AuthPasswordService,
    private readonly sessions: AuthRedisStore,
    private readonly email: AuthEmailService,
    private readonly tokens: AuthTokenService,
  ) {
    this.challengeSecret = new TextEncoder().encode(config.get('AUTH_CHALLENGE_SECRET', { infer: true }));
  }

  async requestSignupCode(emailInput: string, ipAddress: string) {
    const email = this.normalizeEmail(emailInput);
    await this.applyRateLimit({
      name: 'request:signup',
      email,
      ip: ipAddress,
      emailLimit: 3,
      emailTtlSeconds: 3600,
      ipLimit: 20,
      ipTtlSeconds: 900,
    });
    try {
      const cooldownSet = await this.sessions.claimCooldown(`auth:cooldown:signup:${this.hashKey(email)}`, 60);
      if (!cooldownSet) {
        throw new HttpException('요청 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    const user = await this.users.findByEmail(email);
    const shouldSend = !user;
    if (shouldSend) {
      const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
      const emailHash = this.hashKey(email);
      try {
        const stored = await this.sessions.createChallenge({
          key: `auth:challenge:signup:${emailHash}`,
          digest: this.challengeDigest(email, code),
          binding: { userId: null, securityStamp: null },
          ttlSeconds: 600,
        });
        if (stored) {
          await this.email.sendCode(email, code, 'signup').catch(() => undefined);
        }
      } catch {
        throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
      }
    }
    return { message: '요청을 처리했습니다. 대상 계정이 확인되면 안내를 보냈습니다.' };
  }

  async verifySignupCode(emailInput: string, code: string, ipAddress: string) {
    const email = this.normalizeEmail(emailInput);
    await this.applyRateLimit({
      name: 'verify:signup',
      email,
      ip: ipAddress,
      emailLimit: 10,
      emailTtlSeconds: 900,
      ipLimit: 30,
      ipTtlSeconds: 900,
    });
    const token = randomBytes(32).toString('base64url');
    const grant: VerificationGrant = { purpose: 'signup', email, userId: null, securityStamp: null };
    let result;
    try {
      result = await this.sessions.verifyChallenge({
        key: `auth:challenge:signup:${this.hashKey(email)}`,
        grantKey: `auth:grant:${this.hashKey(token)}`,
        digest: this.challengeDigest(email, code),
        grant,
        ttlSeconds: 300,
      });
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    if (result !== 'verified') {
      throw new BadRequestException('인증 코드가 만료되었거나 올바르지 않습니다.');
    }
    return { verificationToken: token };
  }

  async completeSignup(input: { verificationToken: string; nickname: string; password: string }): Promise<AuthResult> {
    const grant = await this.consumeSignupGrant(input.verificationToken);
    if (grant.userId !== null || grant.securityStamp !== null) {
      throw new BadRequestException('인증을 다시 진행해 주세요.');
    }
    const passwordHash = await this.passwords.hash(input.password);
    const nickname = input.nickname.normalize('NFC').trim();
    let user: UserRow;
    try {
      user = await this.database.withTransaction(async () => {
        if (await this.users.findByEmail(grant.email, true)) {
          throw new ConflictException('해당 이메일로 가입할 수 없습니다.');
        }
        return this.users.create({ email: grant.email, nickname, passwordHash, emailVerifiedAt: new Date() });
      });
    } catch (error) {
      if (error instanceof ConflictException || error instanceof BadRequestException) {
        throw error;
      }
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('해당 이메일로 가입할 수 없습니다.');
      }
      throw error;
    }
    return this.createAuthResult(user);
  }

  private async consumeSignupGrant(token: string): Promise<VerificationGrant> {
    let grant;
    try {
      grant = await this.sessions.consumeGrant(`auth:grant:${this.hashKey(token)}`, 'signup');
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    if (!grant) {
      throw new BadRequestException('인증을 다시 진행해 주세요.');
    }
    return grant;
  }

  private challengeDigest(email: string, code: string): string {
    return createHmac('sha256', this.challengeSecret).update(`signup:${email}:${code}`).digest('hex');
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
    const user = await this.users.findByEmail(email);
    const valid = user && !user.withdrawnAt && user.emailVerifiedAt
      ? await this.passwords.verify(user.passwordHash, password)
      : false;
    if (!user || user.withdrawnAt || !user.emailVerifiedAt || !valid) {
      throw new UnauthorizedException('이메일 또는 비밀번호를 확인해 주세요.');
    }
    const newPasswordHash = this.passwords.needsRehash(user.passwordHash) ? await this.passwords.hash(password) : null;
    const current = await this.database.withTransaction(async () => {
      const locked = await this.users.findById(user.id, true);
      if (!locked || locked.withdrawnAt || !locked.emailVerifiedAt
        || locked.securityStamp !== user.securityStamp || locked.passwordHash !== user.passwordHash) {
        throw new UnauthorizedException('이메일 또는 비밀번호를 확인해 주세요.');
      }
      if (newPasswordHash) {
        await this.users.rehashPasswordIfUnchanged({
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
      claims = await this.tokens.verifyRefresh(refreshToken);
    } catch {
      throw new UnauthorizedException('인증 갱신이 필요합니다.');
    }
    const sessionKey = authSessionKey(claims.sessionId);
    let user: UserRow | undefined;
    let session;
    try {
      user = await this.users.findById(BigInt(claims.userId));
      session = await this.sessions.getSession(sessionKey);
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
    if (!user || user.withdrawnAt || !user.emailVerifiedAt || user.securityStamp !== claims.securityStamp
      || !session || session.userId !== claims.userId || session.securityStamp !== claims.securityStamp || session.expiresAt !== claims.expiresAt) {
      throw new UnauthorizedException('인증 갱신이 필요합니다.');
    }
    const nextJti = this.tokens.newTokenId();
    let rotation;
    try {
      rotation = await this.sessions.rotateSession(sessionKey, claims.jti, nextJti);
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
      await this.sessions.deleteSession(sessionKey).catch(() => undefined);
      throw new ServiceUnavailableException('인증 토큰을 발급할 수 없습니다.');
    }
  }

  async logout(sessionId: string): Promise<void> {
    try {
      await this.sessions.deleteSession(authSessionKey(sessionId));
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 사용할 수 없습니다.');
    }
  }

  private async createAuthResult(user: UserRow): Promise<AuthResult> {
    const now = Date.now();
    const sessionId = this.tokens.newSessionId();
    const refreshJti = this.tokens.newTokenId();
    const expiresAt = Math.floor((now + 7 * 24 * 60 * 60_000) / 1000) * 1000;
    try {
      await this.sessions.createSession(authSessionKey(sessionId), {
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
      await this.sessions.deleteSession(authSessionKey(sessionId)).catch(() => undefined);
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
    const accessJti = this.tokens.newTokenId();
    const [access, refresh] = await Promise.all([
      this.tokens.signAccess({
        identity: user,
        sessionId,
        jti: accessJti,
        now,
      }),
      this.tokens.signRefresh({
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
      await this.sessions.incrementLimit(`auth:limit:${name}:email:${this.hashKey(email)}`, emailTtlSeconds, emailLimit);
      await this.sessions.incrementLimit(`auth:limit:${name}:ip:${this.hashKey(ip || 'unknown')}`, ipTtlSeconds, ipLimit);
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
