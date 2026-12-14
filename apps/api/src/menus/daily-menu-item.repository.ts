import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { dailyMenuItems } from '../database/schema.js';

@Injectable()
export class DailyMenuItemRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async replace(id: bigint, values: string[]) {
    await this.delete(id);
    if (values.length) {
      await this.drizzleDbProvider.db.insert(dailyMenuItems).values(values.map((value, position) => ({ menuId: id, position, name: value })));
    }
  }

  async delete(id: bigint) {
    await this.drizzleDbProvider.db.delete(dailyMenuItems).where(eq(dailyMenuItems.menuId, id));
  }
}
