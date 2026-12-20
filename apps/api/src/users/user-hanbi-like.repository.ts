import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { userHanbiLikes } from '../database/schema.js';

@Injectable()
export class UserHanbiLikeRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async create(userId: bigint, hanbiId: bigint): Promise<void> {
    await this.drizzleDbProvider.db.insert(userHanbiLikes).values({ userId, hanbiId })
      .onConflictDoNothing({ target: [userHanbiLikes.userId, userHanbiLikes.hanbiId] });
  }

  async delete(userId: bigint, hanbiId: bigint): Promise<void> {
    await this.drizzleDbProvider.db.delete(userHanbiLikes)
      .where(and(eq(userHanbiLikes.userId, userId), eq(userHanbiLikes.hanbiId, hanbiId)));
  }

  async deleteForUsers(userIds: bigint[]): Promise<void> {
    if (userIds.length) {
      await this.drizzleDbProvider.db.delete(userHanbiLikes).where(inArray(userHanbiLikes.userId, userIds));
    }
  }

  async listHanbiIds(userId: bigint): Promise<bigint[]> {
    const rows = await this.drizzleDbProvider.db.select({ hanbiId: userHanbiLikes.hanbiId })
      .from(userHanbiLikes).where(eq(userHanbiLikes.userId, userId));
    return rows.map(({ hanbiId }) => hanbiId);
  }
}
