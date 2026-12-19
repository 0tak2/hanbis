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
import { UserHanbiLikeRepository } from '../users/user-hanbi-like.repository.js';

export function serializeMenu(row: MenuReadRow): DailyMenuDto {
  return { id: row.id.toString(), hanbiId: row.hanbiId.toString(), mealDate: row.mealDate,
    items: row.items, sourceUrl: row.sourceUrl, publishedAt: row.publishedAt?.toISOString() ?? null,
    photoUrls: row.photoUrls, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), ogImageUrl: row.ogImageUrl };
}

@Injectable()
export class MenuService {
  constructor(
    private readonly drizzleDbProvider: DrizzleDbProvider,
    private readonly hanbiRepository: HanbiRepository,
    private readonly dailyMenuRepository: DailyMenuRepository,
    private readonly menuReadJoinRepository: MenuReadJoinRepository,
    private readonly dailyMenuItemRepository: DailyMenuItemRepository,
    private readonly dailyMenuPhotoRepository: DailyMenuPhotoRepository,
    private readonly menuOgImageRepository: MenuOgImageRepository,
    private readonly todayMenuJoinRepository: TodayMenuJoinRepository,
    private readonly likesRepository: UserHanbiLikeRepository,
  ) {
  }

  async today(date: string, userId?: bigint): Promise<TodayResponseDto> {
    const [rows, likedIds] = await Promise.all([
      this.todayMenuJoinRepository.list(date, false),
      userId === undefined ? [] : this.likesRepository.listHanbiIds(userId),
    ]);
    const liked = new Set(likedIds);
    return { date, hanbis: rows.map(({ hanbi, menu }) => ({
      ...serializeHanbi(hanbi), menu: menu ? serializeMenu(menu) : null, isLiked: liked.has(hanbi.id),
    })) };
  }

  async get(hanbiId: bigint, date: string): Promise<DailyMenuDto> {
    const menu = await this.menuReadJoinRepository.findByDate(hanbiId, date);
    if (!menu) {
      throw new NotFoundException('식단을 찾을 수 없습니다.');
    }
    return serializeMenu(menu);
  }

  async history(hanbiId: bigint, limit: number, before?: string): Promise<MenuPageDto> {
    if (!await this.hanbiRepository.findById(hanbiId)) {
      throw new NotFoundException('매장을 찾을 수 없습니다.');
    }
    const rows = await this.menuReadJoinRepository.history(hanbiId, limit + 1, before);
    const items = rows.slice(0, limit);
    return { items: items.map(serializeMenu), nextCursor: rows.length > limit
      ? Buffer.from(items.at(-1)!.mealDate).toString('base64url') : null };
  }

  async put(hanbiId: bigint, date: string, input: MenuInputDto): Promise<DailyMenuDto> {
    return this.drizzleDbProvider.withTransaction(async () => {
      // 부모 행 잠금으로 식단 수정·폐업 처리·OG 게시의 동시 실행을 직렬화한다.
      if (!await this.hanbiRepository.findById(hanbiId, true)) {
        throw new NotFoundException('매장을 찾을 수 없습니다.');
      }
      const row = await this.dailyMenuRepository.upsert(hanbiId, date, input);
      await this.dailyMenuItemRepository.replace(row.id, input.items);
      await this.dailyMenuPhotoRepository.replace(row.id, input.photoUrls);
      await this.menuOgImageRepository.deleteForMenus([row.id]);
      return serializeMenu((await this.menuReadJoinRepository.findByDate(hanbiId, date))!);
    });
  }

  async delete(hanbiId: bigint, date: string): Promise<void> {
    await this.drizzleDbProvider.withTransaction(async () => {
      if (!await this.hanbiRepository.findById(hanbiId, true)) {
        throw new NotFoundException('매장을 찾을 수 없습니다.');
      }
      const menu = await this.dailyMenuRepository.findByDate(hanbiId, date);
      if (!menu) {
        throw new NotFoundException('식단을 찾을 수 없습니다.');
      }
      await this.dailyMenuItemRepository.delete(menu.id);
      await this.dailyMenuPhotoRepository.delete(menu.id);
      await this.menuOgImageRepository.deleteForMenus([menu.id]);
      await this.dailyMenuRepository.delete(hanbiId, date);
    });
  }
}
