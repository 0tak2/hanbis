import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { hanbiProjection, menuProjection } from '../database/read-projections.js';
import { dailyMenus, hanbis } from '../database/schema.js';

@Injectable()
export class TodayMenuJoinRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  list(date: string, isClosed: boolean) {
    return this.drizzleDbProvider.db.select({ hanbi: hanbiProjection, menu: menuProjection }).from(hanbis)
      .leftJoin(dailyMenus, and(eq(dailyMenus.hanbiId, hanbis.id), eq(dailyMenus.mealDate, date)))
      .where(eq(hanbis.isClosed, isClosed)).orderBy(hanbis.name, hanbis.id);
  }
}
