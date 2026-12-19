import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { UsersRepository } from './users.repository.js';
import { UserHanbiLikeRepository } from './user-hanbi-like.repository.js';
import { UserHanbiLikesJoinRepository } from './user-hanbi-likes.join-repository.js';
import { serializeHanbi } from '../hanbis/hanbi.service.js';
import { serializeMenu } from '../menus/menu.service.js';
import { koreaDate } from '../time.js';
import type { HanbiLikePageDto } from './user-hanbi-likes.dto.js';

@Injectable()
export class UserHanbiLikesService {
  constructor(
    private readonly database: DrizzleDbProvider,
    private readonly usersRepository: UsersRepository,
    private readonly hanbiRepository: HanbiRepository,
    private readonly likesRepository: UserHanbiLikeRepository,
    private readonly likesReadRepository: UserHanbiLikesJoinRepository,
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

  async list({ userId, securityStamp, limit, cursor }: { userId: bigint; securityStamp: number; limit: number; cursor?: bigint }): Promise<HanbiLikePageDto> {
    await this.requireActiveUser(userId, securityStamp, false);
    const rows = await this.likesReadRepository.list({ userId, date: koreaDate(), limit: limit + 1, cursor });
    const page = rows.slice(0, limit);
    return {
      items: page.map(({ hanbi, menu }) => ({ ...serializeHanbi(hanbi), menu: menu ? serializeMenu(menu) : null })),
      nextCursor: rows.length > limit ? page.at(-1)!.id.toString() : null,
    };
  }

  private async requireActiveUser(userId: bigint, securityStamp: number, forUpdate = true): Promise<void> {
    const user = await this.usersRepository.findById(userId, forUpdate);
    if (!user || user.withdrawnAt || !user.emailVerifiedAt || user.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
  }
}
