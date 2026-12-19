import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { vi } from 'vitest';
import { transactionMock } from '../../test/fixtures.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { UsersRepository } from './users.repository.js';
import { UserHanbiLikeRepository } from './user-hanbi-like.repository.js';
import { UserHanbiLikesService } from './user-hanbi-likes.service.js';

describe('매장 즐겨찾기 서비스', () => {
  const database = transactionMock();
  const users = { findById: vi.fn() };
  const hanbis = { findById: vi.fn() };
  const likes = { create: vi.fn(), delete: vi.fn() };
  const input = { userId: 1n, hanbiId: 2n, securityStamp: 3 };
  const service = new UserHanbiLikesService(
    database as unknown as DrizzleDbProvider, users as unknown as UsersRepository,
    hanbis as unknown as HanbiRepository, likes as unknown as UserHanbiLikeRepository,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    users.findById.mockResolvedValue({ emailVerifiedAt: new Date(), withdrawnAt: null, securityStamp: 3 });
    hanbis.findById.mockResolvedValue({ id: 2n });
  });

  it('사용자와 매장을 잠근 뒤 즐겨찾기를 등록한다', async () => {
    await service.add(input);
    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(users.findById).toHaveBeenCalledWith(1n, true);
    expect(hanbis.findById).toHaveBeenCalledWith(2n, true);
    expect(likes.create).toHaveBeenCalledWith(1n, 2n);
  });

  it('매장이 없으면 등록을 거부한다', async () => {
    hanbis.findById.mockResolvedValue(undefined);
    await expect(service.add(input)).rejects.toThrow(NotFoundException);
    expect(likes.create).not.toHaveBeenCalled();
  });

  it('인증 상태가 변경되었으면 등록과 해제를 거부한다', async () => {
    users.findById.mockResolvedValue({ emailVerifiedAt: new Date(), withdrawnAt: null, securityStamp: 4 });
    await expect(service.add(input)).rejects.toThrow(UnauthorizedException);
    await expect(service.remove(input)).rejects.toThrow(UnauthorizedException);
    expect(likes.create).not.toHaveBeenCalled();
    expect(likes.delete).not.toHaveBeenCalled();
  });

  it('해제 시 본인 매핑만 삭제한다', async () => {
    await service.remove(input);
    expect(users.findById).toHaveBeenCalledWith(1n, true);
    expect(likes.delete).toHaveBeenCalledWith(1n, 2n);
  });
});
