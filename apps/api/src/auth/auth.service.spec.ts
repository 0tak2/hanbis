import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import type { UserRow } from '../database/schema.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthEmailService } from './auth-email.service.js';
import { AuthPasswordService } from './auth-password.service.js';
import { AuthRedisStore } from './auth-redis.store.js';
import { AuthService } from './auth.service.js';
import { AuthTokenService } from './auth-token.service.js';

describe('AuthService', () => {
  function makeService(
    database: unknown,
    users: unknown,
    passwords: unknown,
    sessions: unknown,
  ) {
    return new AuthService(
      database as DrizzleDbProvider,
      users as UsersRepository,
      passwords as AuthPasswordService,
      sessions as AuthRedisStore,
      {} as AuthEmailService,
      {} as AuthTokenService,
    );
  }

  function activeUser(overrides: Partial<UserRow> = {}): UserRow {
    return {
      id: 51n,
      email: 'auth@example.com',
      nickname: '인증 사용자',
      passwordHash: 'old-hash',
      emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
      securityStamp: 0,
      withdrawnAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      ...overrides,
    };
  }

  it('Drizzle 원인 오류 23505를 가입 이메일 충돌로 변환한다', async () => {
    const database = { withTransaction: vi.fn(async (action: () => Promise<unknown>) => action()) };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(undefined),
      create: vi.fn().mockRejectedValue({ cause: { code: '23505' } }),
    };
    const passwords = { hash: vi.fn().mockResolvedValue('new-hash') };
    const sessions = { consumeGrant: vi.fn().mockResolvedValue({ purpose: 'signup', email: 'auth@example.com', userId: null, securityStamp: null }) };
    const service = makeService(database, users, passwords, sessions);

    await expect(service.completeSignup({ verificationToken: 'a'.repeat(43), nickname: '인증 사용자', password: '충분히긴Password!123' }))
      .rejects.toMatchObject({ status: 409 });
    expect(users.create).toHaveBeenCalledTimes(1);
  });

  it('비밀번호 검증 중 계정이 바뀌면 행 잠금 재검사에서 로그인을 거부한다', async () => {
    const original = activeUser();
    let current = original;
    let startVerification!: () => void;
    let finishVerification!: (valid: boolean) => void;
    const verificationStarted = new Promise<void>((resolve) => {
      startVerification = resolve;
    });
    const verificationResult = new Promise<boolean>((resolve) => {
      finishVerification = resolve;
    });
    const database = { withTransaction: vi.fn(async (action: () => Promise<unknown>) => action()) };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(original),
      findById: vi.fn().mockImplementation(async () => current),
    };
    const passwords = {
      verify: vi.fn(async () => {
        startVerification();
        return verificationResult;
      }),
      needsRehash: vi.fn().mockReturnValue(false),
    };
    const sessions = {
      incrementLimit: vi.fn().mockResolvedValue(undefined),
      createSession: vi.fn(),
    };
    const service = makeService(database, users, passwords, sessions);
    const login = service.login(original.email, '올바른Password!123', '127.0.0.1');

    await verificationStarted;
    current = activeUser({ passwordHash: 'changed-hash', securityStamp: 1 });
    finishVerification(true);
    await expect(login).rejects.toMatchObject({ status: 401 });
    expect(sessions.createSession).not.toHaveBeenCalled();
  });

  it('비밀번호 변경 커밋 뒤 Redis 정리 실패가 성공한 재설정을 되돌리지 않는다', async () => {
    const user = activeUser();
    const database = { withTransaction: vi.fn(async (action: () => Promise<unknown>) => action()) };
    const users = {
      findById: vi.fn().mockResolvedValue(user),
      replacePasswordAndIncrementSecurityStamp: vi.fn().mockResolvedValue(activeUser({ securityStamp: 1, passwordHash: 'new-hash' })),
    };
    const passwords = { hash: vi.fn().mockResolvedValue('new-hash') };
    const sessions = {
      consumeGrant: vi.fn().mockResolvedValue({ purpose: 'password-reset', email: user.email, userId: user.id.toString(), securityStamp: 0 }),
      invalidateUserState: vi.fn().mockRejectedValue(new Error('REDIS_UNAVAILABLE')),
    };
    const service = makeService(database, users, passwords, sessions);

    await expect(service.completePasswordReset({ verificationToken: 'b'.repeat(43), newPassword: '새로운Password!12345' })).resolves.toBeUndefined();
    expect(users.replacePasswordAndIncrementSecurityStamp).toHaveBeenCalledWith({ id: user.id, expectedSecurityStamp: 0, newPasswordHash: 'new-hash' });
  });
});
