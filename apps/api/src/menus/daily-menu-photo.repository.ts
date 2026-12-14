import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { dailyMenuPhotos } from '../database/schema.js';

@Injectable()
export class DailyMenuPhotoRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async replace(id: bigint, values: string[]) {
    await this.delete(id);
    if (values.length) {
      await this.drizzleDbProvider.db.insert(dailyMenuPhotos).values(values.map((value, position) => ({ menuId: id, position, url: value })));
    }
  }

  async delete(id: bigint) {
    await this.drizzleDbProvider.db.delete(dailyMenuPhotos).where(eq(dailyMenuPhotos.menuId, id));
  }
}
