import { Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { menuOgImages } from '../database/schema.js';

@Injectable()
export class MenuOgImageRepository
{
  constructor(private readonly database: DrizzleDbProvider)
  {
  }

  async attach(menuId: bigint, contentHash: string, imageUrl: string)
  {
    await this.database.db.insert(menuOgImages).values({ menuId, contentHash, imageUrl })
      .onConflictDoUpdate({ target: menuOgImages.menuId, set: { contentHash, imageUrl } });
  }

  async deleteForMenus(menuIds: bigint[])
  {
    if (menuIds.length)
    {
      await this.database.db.delete(menuOgImages).where(inArray(menuOgImages.menuId, menuIds));
    }
  }

  async findByMenuId(menuId: bigint)
  {
    const [row] = await this.database.db.select().from(menuOgImages).where(eq(menuOgImages.menuId, menuId));
    return row;
  }
}
