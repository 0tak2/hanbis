import { vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiService } from './hanbi.service.js';
import { HanbiRepository } from './hanbi.repository.js';
import { HanbiReadJoinRepository } from './hanbi-read.join-repository.js';
import { HanbiBusinessDayRepository } from './hanbi-business-day.repository.js';
import { DailyMenuRepository } from '../menus/daily-menu.repository.js';
import { MenuOgImageRepository } from '../og/menu-og-image.repository.js';
import { hanbiSchema } from './hanbi.dto.js';
import { hanbiRow, transactionMock } from '../../test/fixtures.js';

describe('한뷔 서비스', () =>
{
  const database = transactionMock();
  const hanbis = { findById: vi.fn<(...args: unknown[]) => Promise<unknown>>(), create: vi.fn<(...args: unknown[]) => Promise<unknown>>(), update: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const read = { findById: vi.fn<(...args: unknown[]) => Promise<unknown>>(), list: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const days = { replace: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const images = { deleteForMenus: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  const menus = { listIds: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  let service: HanbiService;

  beforeEach(async () =>
  {
    vi.clearAllMocks();
    hanbis.findById.mockResolvedValue(hanbiRow);
    hanbis.create.mockResolvedValue(hanbiRow);
    read.findById.mockResolvedValue(hanbiRow);
    menus.listIds.mockResolvedValue([{ id: 2n }]);
    const moduleRef = await Test.createTestingModule({ providers: [HanbiService,
      { provide: DrizzleDbProvider, useValue: database }, { provide: HanbiRepository, useValue: hanbis },
      { provide: HanbiReadJoinRepository, useValue: read }, { provide: HanbiBusinessDayRepository, useValue: days },
      { provide: MenuOgImageRepository, useValue: images }, { provide: DailyMenuRepository, useValue: menus },
    ] }).compile();
    service = moduleRef.get(HanbiService);
  });

  it('존재하지 않는 한뷔 조회와 수정을 거부한다', async () =>
  {
    read.findById.mockResolvedValue(undefined);
    await expect(service.get(1n)).rejects.toThrow('한뷔를 찾을 수 없습니다');
    await expect(service.update(1n, { name: '변경' })).rejects.toThrow('한뷔를 찾을 수 없습니다');
    expect(hanbis.update).not.toHaveBeenCalled();
  });

  it('한뷔와 영업일을 한 트랜잭션에서 생성한다', async () =>
  {
    expect((await service.create(hanbiSchema.parse({ name: '한뷔', businessDays: [1, 3] }))).id).toBe('1');
    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(days.replace).toHaveBeenCalledWith(1n, [1, 3]);
  });

  it('좌표 한쪽만 수정하면 저장을 거부한다', async () =>
  {
    await expect(service.update(1n, { latitude: 37 })).rejects.toThrow();
    expect(hanbis.update).not.toHaveBeenCalled();
  });

  it('이름이 바뀔 때만 관련 OG 캐시를 무효화한다', async () =>
  {
    await service.update(1n, { name: hanbiRow.name });
    expect(images.deleteForMenus).not.toHaveBeenCalled();
    await service.update(1n, { name: '새 한뷔', businessDays: [] });
    expect(hanbis.findById).toHaveBeenCalledWith(1n, true);
    expect(images.deleteForMenus).toHaveBeenCalledWith([2n]);
    expect(days.replace).toHaveBeenCalledWith(1n, []);
  });
});
