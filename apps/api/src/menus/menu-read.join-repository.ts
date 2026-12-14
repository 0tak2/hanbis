import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { menuProjection } from '../database/read-projections.js';
import { dailyMenus } from '../database/schema.js';

@Injectable()
export class MenuReadJoinRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async findByDate(hanbiId: bigint, date: string) {
    const [row] = await this.drizzleDbProvider.db.select(menuProjection).from(dailyMenus)
      .where(and(eq(dailyMenus.hanbiId, hanbiId), eq(dailyMenus.mealDate, date)));
    return row;
  }

  history(hanbiId: bigint, limit: number, before?: string) {
    return this.drizzleDbProvider.db.select(menuProjection).from(dailyMenus)
      .where(and(eq(dailyMenus.hanbiId, hanbiId), before ? lt(dailyMenus.mealDate, before) : undefined))
      .orderBy(desc(dailyMenus.mealDate)).limit(limit);
  }
}

export type MenuReadRow = NonNullable<Awaited<ReturnType<MenuReadJoinRepository['findByDate']>>>;
