import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { AuthResult, AuthTokenPair } from '@hanbis/contracts/auth';
import { serializeUser } from '../common/user-profile.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import type { UserRow } from '../database/schema.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthEmailService } from './auth-email.service.js';
import { AuthPasswordService } from './auth-password.service.js';
import { authSessionKey, AuthRedisStore, type AuthPurpose, type VerificationGrant } from './auth-redis.store.js';
import { AuthTokenService } from './auth-token.service.js';

const genericRequestMessage = '메일함을 확인해 주세요. 인증 메일이 도착하지 않으면 잠시 후 다시 요청해 주세요.';

@Injectable()
export class AuthService {
  constructor(
    private readonly drizzleDbProvider: DrizzleDbProvider,
    private readonly usersRepository: UsersRepository,
    private readonly authPasswordService: AuthPasswordService,
    private readonly authRedisStore: AuthRedisStore,
    private readonly authEmailService: AuthEmailService,
    private readonly authTokenService: AuthTokenService,
  ) {
  }

  async requestCode(emailInput: string, purpose: AuthPurpose, ipAddress: string) {
    const email = this.normalizeEmail(emailInput);
    await this.applyRateLimit({
      name: `request:${purpose}`,
      email,
      ip: ipAddress,
      emailLimit: 3,
      emailTtlSeconds: 3600,
      ipLimit: 20,
      ipTtlSeconds: 900,
    });
    try {
      const cooldownSet = await this.authRedisStore.claimCooldown(`auth:cooldown:${purpose}:${this.hashKey(email)}`, 60);
      if (!cooldownSet) {
        throw new HttpException('요청 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    const user = await this.usersRepository.findByEmail(email);
    const shouldSend = purpose === 'signup'
      ? !user
      : purpose === 'password-reset'
        ? Boolean(user?.emailVerifiedAt && !user.withdrawnAt)
        : Boolean(user?.emailVerifiedAt && user.withdrawnAt);
    if (shouldSend) {
      const code = randomBytes(16).toString('base64url');
      const emailHash = this.hashKey(email);
      const challengeKey = `auth:challenge:${purpose}:${emailHash}`;
      const binding = user ? { userId: user.id.toString(), securityStamp: user.securityStamp } : { userId: null, securityStamp: null };
      try {
        const stored = await this.authRedisStore.createChallenge({
          key: challengeKey,
          digest: this.challengeDigest(purpose, email, code),
          binding,
          ttlSeconds: 600,
        });
        if (!stored) {
          return { message: genericRequestMessage };
        }
      } catch {
        throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
      }
      try {
        await this.authEmailService.sendCode(email, code, purpose);
      } catch {
      }
    }
    return { message: genericRequestMessage };
  }

  async verifyCode(emailInput: string, code: string, purpose: AuthPurpose, ipAddress: string) {
    const email = this.normalizeEmail(emailInput);
    await this.applyRateLimit({
      name: `verify:${purpose}`,
      email,
      ip: ipAddress,
      emailLimit: 10,
      emailTtlSeconds: 900,
      ipLimit: 30,
      ipTtlSeconds: 900,
    });
    const token = randomBytes(32).toString('base64url');
    const grant: VerificationGrant = { purpose, email, userId: null, securityStamp: null };
    let result;
    try {
      result = await this.authRedisStore.verifyChallenge({
        key: `auth:challenge:${purpose}:${this.hashKey(email)}`,
        grantKey: `auth:grant:${this.hashKey(token)}`,
        digest: this.challengeDigest(purpose, email, code),
        grant,
        ttlSeconds: 300,
      });
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (result !== 'verified') {
      throw new BadRequestException('인증 코드가 올바르지 않거나 만료되었습니다.');
    }
    return { verificationToken: token };
  }

  async completeSignup(input: { verificationToken: string; nickname: string; password: string }): Promise<AuthResult> {
    const grant = await this.consumeGrant(input.verificationToken, 'signup');
    if (grant.userId !== null || grant.securityStamp !== null) {
      throw new BadRequestException('이메일 인증을 다시 해 주세요.');
    }
    const passwordHash = await this.authPasswordService.hash(input.password);
    const nickname = input.nickname.normalize('NFC');
    let user: UserRow;
    try {
      user = await this.drizzleDbProvider.withTransaction(async () => {
        if (await this.usersRepository.findByEmail(grant.email, true)) {
          throw new ConflictException('해당 이메일로 가입할 수 없습니다.');
        }
        return this.usersRepository.create({ email: grant.email, nickname, passwordHash, emailVerifiedAt: new Date() });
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
    const valid = user && !user.withdrawnAt && user.emailVerifiedAt
      ? await this.authPasswordService.verify(user.passwordHash, password)
      : false;
    if (!user || user.withdrawnAt || !user.emailVerifiedAt || !valid) {
      throw new UnauthorizedException('이메일 또는 비밀번호를 확인해 주세요.');
    }
    const newPasswordHash = this.authPasswordService.needsRehash(user.passwordHash) ? await this.authPasswordService.hash(password) : null;
    const current = await this.drizzleDbProvider.withTransaction(async () => {
      const locked = await this.usersRepository.findById(user.id, true);
      if (!locked || locked.withdrawnAt || !locked.emailVerifiedAt || locked.securityStamp !== user.securityStamp || locked.passwordHash !== user.passwordHash) {
        throw new UnauthorizedException('이메일 또는 비밀번호를 확인해 주세요.');
      }
      if (newPasswordHash) {
        await this.usersRepository.rehashPasswordIfUnchanged({ id: user.id, expectedSecurityStamp: user.securityStamp, expectedPasswordHash: user.passwordHash, newPasswordHash });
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
      throw new UnauthorizedException('로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.');
    }
    let user: UserRow | undefined;
    let session;
    try {
      user = await this.usersRepository.findById(BigInt(claims.userId));
      session = await this.authRedisStore.getSession(authSessionKey(claims.sessionId));
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (!user || user.withdrawnAt || !user.emailVerifiedAt || user.securityStamp !== claims.securityStamp
      || !session || session.userId !== claims.userId || session.securityStamp !== claims.securityStamp || session.expiresAt !== claims.expiresAt) {
      throw new UnauthorizedException('로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.');
    }
    const nextJti = this.authTokenService.newTokenId();
    let rotation;
    try {
      rotation = await this.authRedisStore.rotateSession(authSessionKey(claims.sessionId), claims.jti, nextJti);
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (rotation !== 'rotated') {
      throw new UnauthorizedException('로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.');
    }
    try {
      return await this.createTokenPair({
        user,
        sessionId: claims.sessionId,
        refreshJti: nextJti,
        refreshExpiresAt: claims.expiresAt,
      });
    } catch {
      await this.authRedisStore.deleteSession(authSessionKey(claims.sessionId)).catch(() => undefined);
      throw new ServiceUnavailableException('로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  async logout(sessionId: string): Promise<void> {
    try {
      await this.authRedisStore.deleteSession(authSessionKey(sessionId));
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  async completePasswordReset(input: { verificationToken: string; newPassword: string }): Promise<void> {
    const grant = await this.consumeGrant(input.verificationToken, 'password-reset');
    const user = await this.boundUser(grant, false);
    const newPasswordHash = await this.authPasswordService.hash(input.newPassword);
    await this.drizzleDbProvider.withTransaction(async () => {
      const current = await this.usersRepository.findById(user.id, true);
      if (!current || current.withdrawnAt || !current.emailVerifiedAt || current.securityStamp !== grant.securityStamp) {
        throw new BadRequestException('이메일 인증을 다시 해 주세요.');
      }
      const updated = await this.usersRepository.replacePasswordAndIncrementSecurityStamp({ id: user.id, expectedSecurityStamp: grant.securityStamp!, newPasswordHash });
      if (!updated) {
        throw new BadRequestException('이메일 인증을 다시 해 주세요.');
      }
    });
    await this.authRedisStore.invalidateUserState(user.id.toString(), grant.securityStamp!).catch(() => undefined);
  }

  async completeRecovery(input: { verificationToken: string; newPassword: string }): Promise<AuthResult> {
    const grant = await this.consumeGrant(input.verificationToken, 'recovery');
    const user = await this.boundUser(grant, true);
    const newPasswordHash = await this.authPasswordService.hash(input.newPassword);
    const restored = await this.drizzleDbProvider.withTransaction(async () => {
      const current = await this.usersRepository.findById(user.id, true);
      if (!current || !current.withdrawnAt || current.securityStamp !== grant.securityStamp) {
        throw new BadRequestException('이메일 인증을 다시 해 주세요.');
      }
      const updated = await this.usersRepository.restoreAndIncrementSecurityStamp({ id: user.id, expectedSecurityStamp: grant.securityStamp!, newPasswordHash });
      if (!updated) {
        throw new BadRequestException('이메일 인증을 다시 해 주세요.');
      }
      return updated;
    });
    await this.authRedisStore.invalidateUserState(restored.id.toString(), grant.securityStamp!).catch(() => undefined);
    return this.createAuthResult(restored);
  }

  private async consumeGrant(token: string, purpose: AuthPurpose): Promise<VerificationGrant> {
    let grant;
    try {
      grant = await this.authRedisStore.consumeGrant(`auth:grant:${this.hashKey(token)}`, purpose);
    } catch {
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (!grant) {
      throw new BadRequestException('이메일 인증을 다시 해 주세요.');
    }
    return grant;
  }

  private async boundUser(grant: VerificationGrant, withdrawn: boolean): Promise<UserRow> {
    if (!grant.userId || grant.securityStamp === null) {
      throw new BadRequestException('이메일 인증을 다시 해 주세요.');
    }
    const user = await this.usersRepository.findById(BigInt(grant.userId));
    if (!user || user.email !== grant.email || user.securityStamp !== grant.securityStamp || Boolean(user.withdrawnAt) !== withdrawn) {
      throw new BadRequestException('이메일 인증을 다시 해 주세요.');
    }
    return user;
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
    } catch (error) {
      await this.authRedisStore.deleteSession(authSessionKey(sessionId)).catch(() => undefined);
      if (error instanceof Error && error.message === 'SESSION_REVOKED') {
        throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
      }
      throw new ServiceUnavailableException('로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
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
      throw new ServiceUnavailableException('인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private hashKey(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private challengeDigest(purpose: AuthPurpose, email: string, code: string): string {
    return this.hashKey(`${purpose}:${email}:${code}`);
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
