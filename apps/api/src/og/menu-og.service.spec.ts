import { vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { MenuReadJoinRepository } from '../menus/menu-read.join-repository.js';
import { MenuOgImageRepository } from './menu-og-image.repository.js';
import { MenuOgService } from './menu-og.service.js';
import { OgRenderer } from './og-renderer.js';
import { R2Storage } from '../uploads/r2-storage.js';
import { hanbiRow, menuRow, transactionMock } from '../../test/fixtures.js';

const asyncMock = () => vi.fn<(...args: unknown[]) => Promise<unknown>>();

describe('식단 OG 서비스', () => {
  const hanbis = { findById: asyncMock() };
  const menus = { findByDate: asyncMock() };
  const images = { findByMenuId: asyncMock(), attach: asyncMock() };
  const renderer = { render: asyncMock() };
  const storage = { putObject: asyncMock() };
  let service: MenuOgService;

  beforeEach(async () => {
    vi.resetAllMocks();
    hanbis.findById.mockResolvedValue(hanbiRow);
    menus.findByDate.mockResolvedValue(menuRow);
    renderer.render.mockResolvedValue(Buffer.from('PNG'));
    storage.putObject.mockResolvedValue('https://cdn.example.com/og/image.png');
    const moduleRef = await Test.createTestingModule({ providers: [MenuOgService,
      { provide: DrizzleDbProvider, useValue: transactionMock() }, { provide: HanbiRepository, useValue: hanbis },
      { provide: MenuReadJoinRepository, useValue: menus }, { provide: MenuOgImageRepository, useValue: images },
      { provide: OgRenderer, useValue: renderer }, { provide: R2Storage, useValue: storage },
    ] }).compile();
    service = moduleRef.get(MenuOgService);
  });

  it('식단이 없으면 OG 생성을 거부한다', async () => {
    menus.findByDate.mockResolvedValue(undefined);
    await expect(service.get(1n, menuRow.mealDate)).rejects.toThrow('식단을 찾을 수 없습니다');
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('같은 콘텐츠의 OG 캐시를 재사용한다', async () => {
    await service.get(1n, menuRow.mealDate);
    const hash = images.attach.mock.calls[0][1];
    images.findByMenuId.mockResolvedValue({ contentHash: hash, imageUrl: 'https://cdn.example.com/og/image.png' });
    await service.get(1n, menuRow.mealDate);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(storage.putObject).toHaveBeenCalledTimes(1);
    expect(storage.putObject).toHaveBeenCalledWith({
      key: expect.stringMatching(/^og\/[a-f0-9]{64}\.png$/),
      body: Buffer.from('PNG'),
      contentType: 'image/png',
      cacheControl: 'public, max-age=31536000, immutable',
    });
  });

  it('렌더링 실패 후 캐시를 남기지 않고 다음 요청에서 재시도한다', async () => {
    renderer.render.mockRejectedValueOnce(new Error('렌더링 실패'));
    expect((await service.get(1n, menuRow.mealDate)).imageUrl).toBeNull();
    expect(images.attach).not.toHaveBeenCalled();
    expect((await service.get(1n, menuRow.mealDate)).imageUrl).toContain('/og/');
  });
});
