import { vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { DailyMenuRepository } from './daily-menu.repository.js';
import { DailyMenuItemRepository } from './daily-menu-item.repository.js';
import { DailyMenuPhotoRepository } from './daily-menu-photo.repository.js';
import { MenuReadJoinRepository } from './menu-read.join-repository.js';
import { TodayMenuJoinRepository } from './today-menu.join-repository.js';
import { MenuOgImageRepository } from '../og/menu-og-image.repository.js';
import { MenuService } from './menu.service.js';
import { menuSchema } from './menu.dto.js';
import { hanbiRow, menuRow, transactionMock } from '../../test/fixtures.js';
import { UserHanbiLikeRepository } from '../users/user-hanbi-like.repository.js';

describe('식단 서비스', () => {
  const database = transactionMock();
  const hanbis = { findById: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const menus = { upsert: vi.fn<(...args: unknown[]) => Promise<unknown>>(), findByDate: vi.fn<(...args: unknown[]) => Promise<unknown>>(), delete: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const read = { findByDate: vi.fn<(...args: unknown[]) => Promise<unknown>>(), history: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const items = { replace: vi.fn<(...args: unknown[]) => Promise<unknown>>(), delete: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const photos = { replace: vi.fn<(...args: unknown[]) => Promise<unknown>>(), delete: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const images = { deleteForMenus: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const today = { list: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const likes = { listHanbiIds: vi.fn() };
  let service: MenuService;

  beforeEach(async () => {
    vi.clearAllMocks();
    hanbis.findById.mockResolvedValue(hanbiRow);
    menus.findByDate.mockResolvedValue(menuRow);
    menus.upsert.mockResolvedValue(menuRow);
    read.findByDate.mockResolvedValue(menuRow);
    const moduleRef = await Test.createTestingModule({ providers: [MenuService,
      { provide: DrizzleDbProvider, useValue: database }, { provide: HanbiRepository, useValue: hanbis },
      { provide: DailyMenuRepository, useValue: menus }, { provide: MenuReadJoinRepository, useValue: read },
      { provide: DailyMenuItemRepository, useValue: items }, { provide: DailyMenuPhotoRepository, useValue: photos },
      { provide: MenuOgImageRepository, useValue: images }, { provide: TodayMenuJoinRepository, useValue: today },
      { provide: UserHanbiLikeRepository, useValue: likes },
    ] }).compile();
    service = moduleRef.get(MenuService);
  });

  it('부모 매장이 없으면 식단 저장을 거부한다', async () => {
    hanbis.findById.mockResolvedValue(undefined);
    await expect(service.put(1n, menuRow.mealDate, menuSchema.parse({ items: ['밥'], sourceUrl: menuRow.sourceUrl }))).rejects.toThrow();
    expect(menus.upsert).not.toHaveBeenCalled();
  });

  it('식단과 순서 있는 자식 항목을 저장하고 OG를 무효화한다', async () => {
    const input = menuSchema.parse({ items: ['밥', '국'], sourceUrl: menuRow.sourceUrl });
    expect((await service.put(1n, menuRow.mealDate, input)).items).toEqual(['밥', '국']);
    expect(hanbis.findById).toHaveBeenCalledWith(1n, true);
    expect(items.replace).toHaveBeenCalledWith(2n, ['밥', '국']);
    expect(photos.replace).toHaveBeenCalledWith(2n, []);
    expect(images.deleteForMenus).toHaveBeenCalledWith([2n]);
  });

  it('자식 저장 실패를 삼키지 않고 트랜잭션으로 전파한다', async () => {
    photos.replace.mockRejectedValueOnce(new Error('사진 저장 실패'));
    await expect(service.put(1n, menuRow.mealDate, menuSchema.parse({ items: ['밥'], sourceUrl: menuRow.sourceUrl }))).rejects.toThrow('사진 저장 실패');
    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(images.deleteForMenus).not.toHaveBeenCalled();
  });

  it('식단 삭제 시 모든 자식을 함께 정리한다', async () => {
    await service.delete(1n, menuRow.mealDate);
    expect(items.delete).toHaveBeenCalledWith(2n);
    expect(photos.delete).toHaveBeenCalledWith(2n);
    expect(images.deleteForMenus).toHaveBeenCalledWith([2n]);
    expect(menus.delete).toHaveBeenCalledWith(1n, menuRow.mealDate);
  });

  it('이력의 다음 날짜를 커서로 반환한다', async () => {
    read.history.mockResolvedValue([menuRow, { ...menuRow, mealDate: '2026-11-28' }]);
    const result = await service.history(1n, 1);
    expect(result.items).toHaveLength(1);
    expect(Buffer.from(result.nextCursor!, 'base64url').toString()).toBe(menuRow.mealDate);
  });

  it('오늘 식단이 없는 매장도 응답에 포함한다', async () => {
    today.list.mockResolvedValue([{ hanbi: hanbiRow, menu: null }]);
    expect((await service.today(menuRow.mealDate)).hanbis[0]).toMatchObject({ menu: null, isLiked: false });
    expect(likes.listHanbiIds).not.toHaveBeenCalled();
  });

  it('오늘 식단에 본인의 즐겨찾기 상태를 함께 반환한다', async () => {
    today.list.mockResolvedValue([{ hanbi: hanbiRow, menu: null }, { hanbi: { ...hanbiRow, id: 99n }, menu: null }]);
    likes.listHanbiIds.mockResolvedValue([99n]);
    expect((await service.today(menuRow.mealDate, 3n)).hanbis.map(({ isLiked }) => isLiked)).toEqual([false, true]);
    expect(likes.listHanbiIds).toHaveBeenCalledWith(3n);
  });
});
