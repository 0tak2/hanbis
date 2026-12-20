import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { hanbiProjection, menuProjection } from '../database/read-projections.js';
import { dailyMenus, hanbis, userHanbiLikes } from '../database/schema.js';

@Injectable()
export class UserHanbiLikesJoinRepository {
  constructor(private readonly database: DrizzleDbProvider) {
  }

  list({ userId, date, limit, cursor }: { userId: bigint; date: string; limit: number; cursor?: bigint }) {
    return this.database.db.select({ id: userHanbiLikes.id, hanbi: hanbiProjection, menu: menuProjection })
      .from(userHanbiLikes)
      .innerJoin(hanbis, eq(hanbis.id, userHanbiLikes.hanbiId))
      .leftJoin(dailyMenus, and(eq(dailyMenus.hanbiId, hanbis.id), eq(dailyMenus.mealDate, date)))
      .where(and(eq(userHanbiLikes.userId, userId), cursor === undefined ? undefined : lt(userHanbiLikes.id, cursor)))
      .orderBy(desc(userHanbiLikes.id)).limit(limit);
  }
}
