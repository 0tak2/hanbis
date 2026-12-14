import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { dailyMenus } from '../database/schema.js';
import type { MenuInputDto } from './menu.dto.js';

@Injectable()
export class DailyMenuRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async findByDate(hanbiId: bigint, date: string) {
    const [row] = await this.drizzleDbProvider.db.select().from(dailyMenus).where(and(eq(dailyMenus.hanbiId, hanbiId), eq(dailyMenus.mealDate, date)));
    return row;
  }

  history(hanbiId: bigint, limit: number, before?: string) {
    return this.drizzleDbProvider.db.select().from(dailyMenus).where(and(eq(dailyMenus.hanbiId, hanbiId), before ? lt(dailyMenus.mealDate, before) : undefined))
      .orderBy(desc(dailyMenus.mealDate)).limit(limit);
  }

  async upsert(hanbiId: bigint, mealDate: string, input: MenuInputDto) {
    const values = { sourceUrl: input.sourceUrl, publishedAt: input.publishedAt ? new Date(input.publishedAt) : null };
    const [row] = await this.drizzleDbProvider.db.insert(dailyMenus).values({ hanbiId, mealDate, ...values })
      .onConflictDoUpdate({ target: [dailyMenus.hanbiId, dailyMenus.mealDate], set: {
        ...values, updatedAt: new Date(),
      } }).returning();
    return row;
  }

  async delete(hanbiId: bigint, date: string) {
    const rows = await this.drizzleDbProvider.db.delete(dailyMenus).where(and(eq(dailyMenus.hanbiId, hanbiId), eq(dailyMenus.mealDate, date))).returning({ id: dailyMenus.id });
    return rows.length > 0;
  }

  async listIds(hanbiId: bigint) {
    return this.drizzleDbProvider.db.select({ id: dailyMenus.id }).from(dailyMenus).where(eq(dailyMenus.hanbiId, hanbiId));
  }
}
