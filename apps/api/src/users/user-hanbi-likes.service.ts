import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { UsersRepository } from './users.repository.js';
import { UserHanbiLikeRepository } from './user-hanbi-like.repository.js';

@Injectable()
export class UserHanbiLikesService {
  constructor(
    private readonly database: DrizzleDbProvider,
    private readonly usersRepository: UsersRepository,
    private readonly hanbiRepository: HanbiRepository,
    private readonly likesRepository: UserHanbiLikeRepository,
  ) {
  }

  async add({ userId, hanbiId, securityStamp }: { userId: bigint; hanbiId: bigint; securityStamp: number }): Promise<void> {
    await this.database.withTransaction(async () => {
      await this.requireActiveUser(userId, securityStamp);
      if (!await this.hanbiRepository.findById(hanbiId, true)) {
        throw new NotFoundException('매장을 찾을 수 없습니다.');
      }
      await this.likesRepository.create(userId, hanbiId);
    });
  }

  async remove({ userId, hanbiId, securityStamp }: { userId: bigint; hanbiId: bigint; securityStamp: number }): Promise<void> {
    await this.database.withTransaction(async () => {
      await this.requireActiveUser(userId, securityStamp);
      await this.likesRepository.delete(userId, hanbiId);
    });
  }

  private async requireActiveUser(userId: bigint, securityStamp: number): Promise<void> {
    const user = await this.usersRepository.findById(userId, true);
    if (!user || user.withdrawnAt || !user.emailVerifiedAt || user.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
  }
}
