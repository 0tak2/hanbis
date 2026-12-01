import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { MenuReadJoinRepository, type MenuReadRow } from './menu-read.join-repository.js';
import { DailyMenuItemRepository } from './daily-menu-item.repository.js';
import { DailyMenuPhotoRepository } from './daily-menu-photo.repository.js';
import { MenuOgImageRepository } from '../og/menu-og-image.repository.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { serializeHanbi } from '../hanbis/hanbi.service.js';
import type { TodayResponseDto } from '../hanbis/hanbi.dto.js';
import { DailyMenuRepository } from './daily-menu.repository.js';
import { TodayMenuJoinRepository } from './today-menu.join-repository.js';
import type { DailyMenuDto, MenuInputDto, MenuPageDto } from './menu.dto.js';

export function serializeMenu(row: MenuReadRow): DailyMenuDto
{
  return { id: row.id.toString(), hanbiId: row.hanbiId.toString(), mealDate: row.mealDate,
    items: row.items, sourceUrl: row.sourceUrl, publishedAt: row.publishedAt?.toISOString() ?? null,
    photoUrls: row.photoUrls, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), ogImageUrl: row.ogImageUrl };
}

@Injectable()
export class MenuService
{
  constructor(
    private readonly database: DrizzleDbProvider,
    private readonly hanbis: HanbiRepository,
    private readonly menus: DailyMenuRepository,
    private readonly read: MenuReadJoinRepository,
    private readonly items: DailyMenuItemRepository,
    private readonly photos: DailyMenuPhotoRepository,
    private readonly images: MenuOgImageRepository,
    private readonly todayMenus: TodayMenuJoinRepository,
  )
  {
  }

  async today(date: string): Promise<TodayResponseDto>
  {
    return { date, hanbis: (await this.todayMenus.list(date, false)).map(({ hanbi, menu }) => ({
      ...serializeHanbi(hanbi), menu: menu ? serializeMenu(menu) : null,
    })) };
  }

  async get(hanbiId: bigint, date: string): Promise<DailyMenuDto>
  {
    const menu = await this.read.findByDate(hanbiId, date);
    if (!menu)
    {
      throw new NotFoundException('식단을 찾을 수 없습니다.');
    }
    return serializeMenu(menu);
  }

  async history(hanbiId: bigint, limit: number, before?: string): Promise<MenuPageDto>
  {
    if (!await this.hanbis.findById(hanbiId))
    {
      throw new NotFoundException('한뷔를 찾을 수 없습니다.');
    }
    const rows = await this.read.history(hanbiId, limit + 1, before);
    const items = rows.slice(0, limit);
    return { items: items.map(serializeMenu), nextCursor: rows.length > limit
      ? Buffer.from(items.at(-1)!.mealDate).toString('base64url') : null };
  }

  async put(hanbiId: bigint, date: string, input: MenuInputDto): Promise<DailyMenuDto>
  {
    return this.database.withTransaction(async () =>
    {
      // The parent row lock serializes writes, closure changes and OG publication.
      if (!await this.hanbis.findById(hanbiId, true))
      {
        throw new NotFoundException('한뷔를 찾을 수 없습니다.');
      }
      const row = await this.menus.upsert(hanbiId, date, input);
      await this.items.replace(row.id, input.items);
      await this.photos.replace(row.id, input.photoUrls);
      await this.images.deleteForMenus([row.id]);
      return serializeMenu((await this.read.findByDate(hanbiId, date))!);
    });
  }

  async delete(hanbiId: bigint, date: string): Promise<void>
  {
    await this.database.withTransaction(async () =>
    {
      if (!await this.hanbis.findById(hanbiId, true))
      {
        throw new NotFoundException('한뷔를 찾을 수 없습니다.');
      }
      const menu = await this.menus.findByDate(hanbiId, date);
      if (!menu)
      {
        throw new NotFoundException('식단을 찾을 수 없습니다.');
      }
      await this.items.delete(menu.id);
      await this.photos.delete(menu.id);
      await this.images.deleteForMenus([menu.id]);
      await this.menus.delete(hanbiId, date);
    });
  }
}
