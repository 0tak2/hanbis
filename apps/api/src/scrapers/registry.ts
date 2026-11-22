import { Inject, Injectable } from '@nestjs/common';
import { Database } from '../db';
import { InstagramAdapter, InstagramClient } from './instagram';
import { KakaoAdapter } from './kakao';
import type { ScraperAdapter } from './types';
import type { ScrapeSource } from '@prisma/client';

@Injectable()
export class ScraperRegistry {
  private readonly adapters: Map<string, ScraperAdapter>;
  constructor(@Inject(InstagramClient) instagram: InstagramClient, @Inject(Database) private readonly db: Database) {
    this.adapters = new Map<string, ScraperAdapter>([
      ['kakao_channel', new KakaoAdapter()],
      ['instagram', new InstagramAdapter(() => instagram.get())],
    ]);
  }

  async scrape(source: ScrapeSource) {
    const adapter = this.adapters.get(source.type);
    if (!adapter) throw new Error(`지원하지 않는 소스 타입: ${source.type}`);
    if (source.type !== 'instagram') return adapter.scrape(source);
    // All Instagram sources share a single device/session, including separate CLI processes.
    const result = await this.db.withLock('hanbis:instagram-session', () => adapter.scrape(source));
    if (result === undefined) throw new Error('Instagram 세션이 다른 수집 또는 로그인에서 사용 중입니다.');
    return result;
  }
}
