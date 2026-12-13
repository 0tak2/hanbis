import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { AuthPasswordService } from '../auth/auth-password.service.js';
import { AuthRedisStore } from '../auth/auth-redis.store.js';
import { serializeUser } from '../common/user-profile.js';
import { UsersRepository } from './users.repository.js';
import type { UserRow } from '../database/schema.js';
import type { UserProfileDto, UserPurgeResultDto } from './user.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly drizzleDbProvider: DrizzleDbProvider,
    private readonly usersRepository: UsersRepository,
    private readonly authPasswordService: AuthPasswordService,
    private readonly authRedisStore: AuthRedisStore,
  ) {
  }

  async getProfile(id: bigint, securityStamp: number): Promise<UserProfileDto> {
    const row = await this.usersRepository.findById(id);
    if (!row || row.withdrawnAt || row.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
    }
    return serializeUser(row);
  }

  async updateProfile(id: bigint, securityStamp: number, nickname: string): Promise<UserProfileDto> {
    return this.drizzleDbProvider.withTransaction(async () => {
      const current = await this.getActiveUser(id, securityStamp, true);
      const updated = await this.usersRepository.updateNickname(current.id, nickname);
      if (!updated) {
        throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
      }
      return serializeUser(updated);
    });
  }

  async changePassword(id: bigint, securityStamp: number, currentPassword: string, newPassword: string): Promise<void> {
    const current = await this.usersRepository.findById(id);
    if (!current || current.withdrawnAt || current.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
    }
    if (!await this.authPasswordService.verify(current.passwordHash, this.authPasswordService.normalize(currentPassword))) {
      throw new BadRequestException('현재 비밀번호가 올바르지 않습니다.');
    }
    const newPasswordHash = await this.authPasswordService.hash(this.authPasswordService.normalize(newPassword));
    await this.drizzleDbProvider.withTransaction(async () => {
      const locked = await this.getActiveUser(id, securityStamp, true);
      if (locked.passwordHash !== current.passwordHash) {
        throw new ConflictException('계정 정보가 변경되었습니다. 다시 시도해 주세요.');
      }
      const updated = await this.usersRepository.changePasswordAndIncrementSecurityStamp({
        id,
        expectedSecurityStamp: securityStamp,
        expectedPasswordHash: current.passwordHash,
        newPasswordHash,
      });
      if (!updated) {
        throw new ConflictException('계정 정보가 변경되었습니다. 다시 시도해 주세요.');
      }
    });
    await this.authRedisStore.invalidateUserState(id.toString(), securityStamp).catch(() => undefined);
  }

  async withdraw(id: bigint, securityStamp: number, currentPassword: string): Promise<void> {
    const current = await this.usersRepository.findById(id);
    if (!current || current.withdrawnAt || current.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
    }
    if (!await this.authPasswordService.verify(current.passwordHash, this.authPasswordService.normalize(currentPassword))) {
      throw new BadRequestException('현재 비밀번호가 올바르지 않습니다.');
    }
    await this.drizzleDbProvider.withTransaction(async () => {
      const locked = await this.getActiveUser(id, securityStamp, true);
      if (locked.passwordHash !== current.passwordHash) {
        throw new ConflictException('계정 정보가 변경되었습니다. 다시 시도해 주세요.');
      }
      const updated = await this.usersRepository.withdrawAndIncrementSecurityStamp({
        id,
        expectedSecurityStamp: securityStamp,
        expectedPasswordHash: current.passwordHash,
      });
      if (!updated) {
        throw new ConflictException('계정 정보가 변경되었습니다. 다시 시도해 주세요.');
      }
    });
    await this.authRedisStore.invalidateUserState(id.toString(), securityStamp).catch(() => undefined);
  }

  async purgeWithdrawn(withdrawnBefore: Date, limit: number, cursor?: bigint): Promise<UserPurgeResultDto> {
    const result = await this.drizzleDbProvider.withTransaction(async () => {
      const candidates = await this.usersRepository.lockPurgeCandidates(withdrawnBefore, cursor, limit);
      const eligible = candidates.filter(({ withdrawnAt }) => withdrawnAt !== null && withdrawnAt < withdrawnBefore);
      const deleted = await this.usersRepository.deleteByIds(eligible.map(({ id }) => id));
      const candidatesById = new Map(eligible.map(({ id, securityStamp }) => [id, securityStamp]));
      return {
        deletedUsers: deleted.map((id) => ({ id, securityStamp: candidatesById.get(id)! })),
        nextCursor: eligible.length === limit && deleted.length === eligible.length ? eligible.at(-1)!.id.toString() : null,
      };
    });
    await Promise.all(result.deletedUsers.map(({ id, securityStamp }) => this.authRedisStore.invalidateUserState(id.toString(), securityStamp).catch(() => undefined)));
    return { deletedCount: result.deletedUsers.length, nextCursor: result.nextCursor };
  }

  private async getActiveUser(id: bigint, securityStamp: number, forUpdate = false): Promise<UserRow> {
    const row = await this.usersRepository.findById(id, forUpdate);
    if (!row || row.withdrawnAt || row.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
    }
    return row;
  }
}
