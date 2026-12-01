import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { dailyMenuItems } from '../database/schema.js';

@Injectable()
export class DailyMenuItemRepository
{
  constructor(private readonly database: DrizzleDbProvider)
  {
  }

  async replace(id: bigint, values: string[])
  {
    await this.delete(id);
    if (values.length)
    {
      await this.database.db.insert(dailyMenuItems).values(values.map((value, position) => ({ menuId: id, position, name: value })));
    }
  }

  async delete(id: bigint)
  {
    await this.database.db.delete(dailyMenuItems).where(eq(dailyMenuItems.menuId, id));
  }
}
