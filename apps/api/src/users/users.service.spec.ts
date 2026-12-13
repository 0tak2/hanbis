import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { vi } from 'vitest';
import { transactionMock } from '../../test/fixtures.js';
import { AuthPasswordService } from '../auth/auth-password.service.js';
import { AuthRedisStore } from '../auth/auth-redis.store.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

const userRow = {
  id: 31n,
  email: 'user@example.com',
  nickname: '테스트 사용자',
  passwordHash: 'argon2-old-hash',
  emailVerifiedAt: new Date('2026-11-20T00:00:00.000Z'),
  securityStamp: 2,
  withdrawnAt: null,
  createdAt: new Date('2026-11-19T00:00:00.000Z'),
  updatedAt: new Date('2026-11-19T00:00:00.000Z'),
};

describe('사용자 서비스', () => {
  const database = transactionMock();
  const users = {
    findById: vi.fn(), updateNickname: vi.fn(), changePasswordAndIncrementSecurityStamp: vi.fn(),
    withdrawAndIncrementSecurityStamp: vi.fn(), lockPurgeCandidates: vi.fn(), deleteByIds: vi.fn(),
  };
  const passwords = { normalize: vi.fn((value: string) => value.normalize('NFC')), verify: vi.fn(), hash: vi.fn() };
  const authStore = { invalidateUserState: vi.fn() };
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    users.findById.mockResolvedValue(userRow);
    users.updateNickname.mockResolvedValue({ ...userRow, nickname: '새 닉네임' });
    users.changePasswordAndIncrementSecurityStamp.mockResolvedValue(userRow);
    users.withdrawAndIncrementSecurityStamp.mockResolvedValue(userRow);
    users.lockPurgeCandidates.mockResolvedValue([]);
    users.deleteByIds.mockResolvedValue([]);
    passwords.verify.mockResolvedValue(true);
    passwords.hash.mockResolvedValue('argon2-new-hash');
    authStore.invalidateUserState.mockResolvedValue(undefined);
    service = new UsersService(
      database as unknown as DrizzleDbProvider,
      users as unknown as UsersRepository,
      passwords as unknown as AuthPasswordService,
      authStore as unknown as AuthRedisStore,
    );
  });

  it('프로필 응답에서 비밀번호 해시와 내부 보안 스탬프를 제외한다', async () => {
    await expect(service.getProfile(31n, 2)).resolves.toEqual({
      id: '31', email: 'user@example.com', nickname: '테스트 사용자',
      emailVerifiedAt: '2026-11-20T00:00:00.000Z', createdAt: '2026-11-19T00:00:00.000Z',
    });
  });

  it('탈퇴했거나 보안 스탬프가 다른 계정의 프로필 조회를 거부한다', async () => {
    users.findById.mockResolvedValueOnce({ ...userRow, withdrawnAt: new Date() });
    await expect(service.getProfile(31n, 2)).rejects.toThrow(UnauthorizedException);
    users.findById.mockResolvedValueOnce(userRow);
    await expect(service.getProfile(31n, 1)).rejects.toThrow(UnauthorizedException);
  });

  it('현재 비밀번호가 틀리면 비밀번호를 변경하지 않는다', async () => {
    passwords.verify.mockResolvedValue(false);
    await expect(service.changePassword(31n, 2, 'wrong', 'a-very-long-new-password')).rejects.toThrow(BadRequestException);
    expect(database.withTransaction).not.toHaveBeenCalled();
    expect(users.changePasswordAndIncrementSecurityStamp).not.toHaveBeenCalled();
  });

  it('비밀번호 변경 시 해시를 트랜잭션 전에 만들고 사용자 인증 상태를 무효화한다', async () => {
    users.changePasswordAndIncrementSecurityStamp.mockResolvedValue({ ...userRow, securityStamp: 3 });
    await service.changePassword(31n, 2, 'current-password', 'a-very-long-new-password');
    expect(passwords.verify).toHaveBeenCalledWith('argon2-old-hash', 'current-password');
    expect(passwords.hash).toHaveBeenCalledWith('a-very-long-new-password');
    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(users.findById).toHaveBeenLastCalledWith(31n, true);
    expect(users.changePasswordAndIncrementSecurityStamp).toHaveBeenCalledWith({
      id: 31n, expectedSecurityStamp: 2, expectedPasswordHash: 'argon2-old-hash', newPasswordHash: 'argon2-new-hash',
    });
    expect(authStore.invalidateUserState).toHaveBeenCalledWith('31', 2);
  });

  it('비밀번호 검증 후 해시가 바뀌면 변경을 거부한다', async () => {
    users.findById.mockResolvedValueOnce(userRow).mockResolvedValueOnce({ ...userRow, passwordHash: 'argon2-raced-hash' });
    await expect(service.changePassword(31n, 2, 'current-password', 'a-very-long-new-password')).rejects.toThrow(ConflictException);
    expect(users.changePasswordAndIncrementSecurityStamp).not.toHaveBeenCalled();
  });

  it('비밀번호 검증 후 보안 스탬프가 바뀌면 변경을 거부한다', async () => {
    users.findById.mockResolvedValueOnce(userRow).mockResolvedValueOnce({ ...userRow, securityStamp: 3 });
    await expect(service.changePassword(31n, 2, 'current-password', 'a-very-long-new-password')).rejects.toThrow(UnauthorizedException);
    expect(users.changePasswordAndIncrementSecurityStamp).not.toHaveBeenCalled();
    expect(authStore.invalidateUserState).not.toHaveBeenCalled();
  });

  it('탈퇴 비밀번호가 틀리면 계정을 변경하지 않는다', async () => {
    passwords.verify.mockResolvedValue(false);
    await expect(service.withdraw(31n, 2, 'wrong')).rejects.toThrow(BadRequestException);
    expect(database.withTransaction).not.toHaveBeenCalled();
    expect(users.withdrawAndIncrementSecurityStamp).not.toHaveBeenCalled();
  });

  it('계정 탈퇴를 커밋한 뒤 사용자 인증 상태를 무효화한다', async () => {
    await service.withdraw(31n, 2, 'current-password');
    expect(users.findById).toHaveBeenLastCalledWith(31n, true);
    expect(users.withdrawAndIncrementSecurityStamp).toHaveBeenCalledWith({
      id: 31n, expectedSecurityStamp: 2, expectedPasswordHash: 'argon2-old-hash',
    });
    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(authStore.invalidateUserState).toHaveBeenCalledWith('31', 2);
  });

  it('인증 상태 정리에 실패해도 비밀번호 변경 성공은 유지한다', async () => {
    authStore.invalidateUserState.mockRejectedValue(new Error('REDIS_UNAVAILABLE'));
    await expect(service.changePassword(31n, 2, 'current-password', 'a-very-long-new-password')).resolves.toBeUndefined();
    expect(users.changePasswordAndIncrementSecurityStamp).toHaveBeenCalledTimes(1);
  });

  it('탈퇴 계정 정리에서 잠근 후보만 지우고 다음 커서를 반환한다', async () => {
    const withdrawnAt = new Date('2026-11-30T00:00:00.000Z');
    users.lockPurgeCandidates.mockResolvedValue([
      { ...userRow, id: 41n, withdrawnAt }, { ...userRow, id: 44n, withdrawnAt },
    ]);
    users.deleteByIds.mockResolvedValue([41n, 44n]);
    await expect(service.purgeWithdrawn(new Date('2026-12-01T00:00:00.000Z'), 2, 30n)).resolves.toEqual({
      deletedCount: 2, nextCursor: '44',
    });
    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(users.lockPurgeCandidates).toHaveBeenCalledWith(new Date('2026-12-01T00:00:00.000Z'), 30n, 2);
    expect(users.deleteByIds).toHaveBeenCalledWith([41n, 44n]);
    expect(authStore.invalidateUserState).toHaveBeenCalledTimes(2);
    expect(authStore.invalidateUserState).toHaveBeenNthCalledWith(1, '41', 2);
    expect(authStore.invalidateUserState).toHaveBeenNthCalledWith(2, '44', 2);
  });

  it('정리 후보에서 활성·기준 시각과 같은 계정을 제외한다', async () => {
    const withdrawnBefore = new Date('2026-12-01T00:00:00.000Z');
    users.lockPurgeCandidates.mockResolvedValue([
      { ...userRow, id: 41n, withdrawnAt: new Date('2026-11-30T00:00:00.000Z') },
      { ...userRow, id: 44n, withdrawnAt: null },
      { ...userRow, id: 45n, withdrawnAt: withdrawnBefore },
    ]);
    users.deleteByIds.mockResolvedValue([41n]);
    await expect(service.purgeWithdrawn(withdrawnBefore, 3)).resolves.toEqual({ deletedCount: 1, nextCursor: null });
    expect(users.deleteByIds).toHaveBeenCalledWith([41n]);
    expect(authStore.invalidateUserState).toHaveBeenCalledTimes(1);
    expect(authStore.invalidateUserState).toHaveBeenCalledWith('41', 2);
  });
});
