import { createHash } from 'node:crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiRepository } from '../hanbis/hanbi.repository.js';
import { MenuReadJoinRepository } from '../menus/menu-read.join-repository.js';
import { MenuOgImageRepository } from './menu-og-image.repository.js';
import type { MenuOgDto } from '../menus/menu.dto.js';
import { R2Storage } from '../uploads/r2-storage.js';
import { OG_HEIGHT, OG_TEMPLATE_VERSION, OG_WIDTH, OgRenderer, type OgInput } from './og-renderer.js';

@Injectable()
export class MenuOgService {
  private readonly logger = new Logger(MenuOgService.name);

  private readonly pending = new Map<string, Promise<string>>();

  constructor(
    private readonly drizzleDbProvider: DrizzleDbProvider,
    private readonly hanbiRepository: HanbiRepository,
    private readonly menuReadJoinRepository: MenuReadJoinRepository,
    private readonly menuOgImageRepository: MenuOgImageRepository,
    private readonly r2Storage: R2Storage,
    private readonly ogRenderer: OgRenderer,
  ) {
  }

  private hash(input: OgInput): string {
    return createHash('sha256').update(JSON.stringify({ version: OG_TEMPLATE_VERSION, ...input })).digest('hex');
  }

  private async snapshot(hanbiId: bigint, date: string) {
    const hanbi = await this.hanbiRepository.findById(hanbiId, true);
    const menu = await this.menuReadJoinRepository.findByDate(hanbiId, date);
    if (!hanbi || !menu) {
      throw new NotFoundException('식단을 찾을 수 없습니다.');
    }
    const input = { name: hanbi.name, date, items: menu.items };
    return { input, menu, hash: this.hash(input) };
  }

  private generate(hash: string, input: OgInput): Promise<string> {
    const existing = this.pending.get(hash);
    if (existing) {
      return existing;
    }
    const promise = (async () => {
      try {
        return await this.r2Storage.putObject({
          key: `og/${hash}.png`,
          body: await this.ogRenderer.render(input),
          contentType: 'image/png',
          cacheControl: 'public, max-age=31536000, immutable',
        });
      } finally {
        this.pending.delete(hash);
      }
    })();
    this.pending.set(hash, promise);
    return promise;
  }

  async get(hanbiId: bigint, date: string): Promise<MenuOgDto> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await this.drizzleDbProvider.withTransaction(() => this.snapshot(hanbiId, date));
      const cached = await this.menuOgImageRepository.findByMenuId(snapshot.menu.id);
      if (cached?.contentHash === snapshot.hash) {
        return { imageUrl: cached.imageUrl, width: OG_WIDTH, height: OG_HEIGHT };
      }
      let url: string;
      try {
        url = await this.generate(snapshot.hash, snapshot.input);
      } catch {
        this.logger.warn('식단 OG 생성에 실패했습니다. 다음 요청에서 재시도합니다.');
        return { imageUrl: null, width: OG_WIDTH, height: OG_HEIGHT };
      }
      const published = await this.drizzleDbProvider.withTransaction(async () => {
        const current = await this.snapshot(hanbiId, date);
        if (current.hash !== snapshot.hash || current.menu.id !== snapshot.menu.id) {
          return false;
        }
        await this.menuOgImageRepository.attach(current.menu.id, snapshot.hash, url);
        return true;
      });
      if (published) {
        return { imageUrl: url, width: OG_WIDTH, height: OG_HEIGHT };
      }
    }
    return { imageUrl: null, width: OG_WIDTH, height: OG_HEIGHT };
  }
}
