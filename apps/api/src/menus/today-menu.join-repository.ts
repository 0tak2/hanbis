import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { hanbiProjection, menuProjection } from '../database/read-projections.js';
import { dailyMenus, hanbis } from '../database/schema.js';

// Read-only join for the home page; business rules live in MenuService.
@Injectable()
export class TodayMenuJoinRepository
{
  constructor(private readonly database: DrizzleDbProvider)
  {
  }

  list(date: string, isClosed: boolean)
  {
    return this.database.db.select({ hanbi: hanbiProjection, menu: menuProjection }).from(hanbis)
      .leftJoin(dailyMenus, and(eq(dailyMenus.hanbiId, hanbis.id), eq(dailyMenus.mealDate, date)))
      .where(eq(hanbis.isClosed, isClosed)).orderBy(hanbis.name, hanbis.id);
  }
}
