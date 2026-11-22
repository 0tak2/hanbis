import { Controller, Get, Inject, NotFoundException, Param, Query, Res, ServiceUnavailableException } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { access } from 'node:fs/promises';
import { settings } from './config';
import { Database } from './db';
import { MenuQueries, validate } from './queries';
import { ImageStorage } from './storage';

@Controller('api/hanbis')
export class HanbiController {
  constructor(@Inject(MenuQueries) private readonly queries: MenuQueries) {}
  @Get() today(@Query('date') date?: string) { return this.queries.today(date); }
  @Get(':id') hanbi(@Param('id') id: string) { return this.queries.hanbi(id); }
  @Get(':id/menus') history(@Param('id') id: string, @Query('cursor') cursor?: string, @Query('limit') limit?: string) {
    return this.queries.history(id, cursor, limit);
  }
}

@Controller()
export class SystemController {
  constructor(@Inject(Database) private readonly db: Database, @Inject(ImageStorage) private readonly storage: ImageStorage) {}

  @Get('health')
  async health() {
    const [database, ocr] = await Promise.allSettled([
      this.db.$queryRaw`SELECT 1`,
      fetch(`${settings.OCR_URL}/health`, { signal: AbortSignal.timeout(3000) }).then((response) => {
        if (!response.ok) throw new Error('OCR 워커 오류');
        return response.json();
      }),
    ]);
    const status = { database: database.status === 'fulfilled', ocr: ocr.status === 'fulfilled' };
    if (!status.database || !status.ocr) throw new ServiceUnavailableException({ status: 'degraded', ...status });
    return { status: 'ok', ...status };
  }

  @Get('media/:imageId')
  async media(@Param('imageId') imageId: string, @Res() response: Response) {
    validate(z.uuid(), imageId);
    const image = await this.db.menuImage.findFirst({
      where: { id: imageId, post: { source: { hanbi: { active: true } } } },
    });
    if (!image) throw new NotFoundException('이미지를 찾을 수 없습니다.');
    const path = this.storage.absolute(image.filePath);
    try { await access(path); } catch { throw new NotFoundException('이미지 파일이 없습니다.'); }
    response.setHeader('Content-Type', image.mimeType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    response.sendFile(path);
  }
}
