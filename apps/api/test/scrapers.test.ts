import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { chromium } from 'playwright';
import type { ScrapeSource } from '@prisma/client';
import type { IgFlare } from 'igflare';
import kakao from './fixtures/kakao.json';
import instagram from './fixtures/instagram.json';
import { KakaoAdapter, parseKakaoPosts } from '../src/scrapers/kakao';
import { InstagramAdapter, latestInstagramPost, parseInstagramPost } from '../src/scrapers/instagram';

const source: ScrapeSource = {
  id: '00000000-0000-4000-8000-000000000001', hanbiId: '00000000-0000-4000-8000-000000000001',
  type: 'kakao_channel', url: 'https://pf.kakao.com/_jxjLzn/posts',
  config: { username: 'green_food_buffet' }, active: true, cron: '0 10 * * *', createdAt: new Date(),
};

describe('source adapters', () => {
  it('selects the top Kakao post and original image URLs in order', () => {
    const result = parseKakaoPosts(kakao)!;
    expect(result.externalId).toBe('115309323');
    expect(result.publishedAt?.toISOString()).toBe('2026-11-20T06:56:00.000Z');
    expect(result.images).toHaveLength(1);
    expect(result.images[0]).toMatch(/\/img.png$/);
    const two = structuredClone(kakao);
    two.items[0].media.push({ ...two.items[0].media[0], url: 'https://example.com/second.png' });
    two.items.push({ ...two.items[0], id: 999, published_at: Date.now() });
    expect(parseKakaoPosts(two)?.images[1]).toBe('https://example.com/second.png');
    expect(parseKakaoPosts(two)?.externalId).toBe('115309323');
  });
  it('uses alternate source metadata and allows absent timestamps for downstream fallbacks', () => {
    const invalid = structuredClone(kakao) as unknown as { items: Record<string, unknown>[] };
    delete invalid.items[0].published_at;
    expect(parseKakaoPosts(invalid)?.publishedAt?.toISOString()).toBe('2026-11-20T06:56:00.000Z');
    delete invalid.items[0].created_at;
    expect(parseKakaoPosts(invalid)?.publishedAt).toBeNull();
    expect(latestInstagramPost([{ id: 'missing-date' }])?.id).toBe('missing-date');
    expect(parseInstagramPost({ id: 'no-date', code: 'no-date', media_type: 1 }).publishedAt).toBeNull();
  });
  it('returns no post on an empty feed, and never substitutes an older image post', () => {
    expect(parseKakaoPosts({ items: [] })).toBeNull();
    expect(latestInstagramPost([])).toBeNull();
    const post = { id: 'video', code: 'video', taken_at: Date.now() / 1000, media_type: 2 };
    expect(parseInstagramPost(post).images).toEqual([]);
  });
  it('ranks Instagram timestamps above pinned ordering and preserves carousel photos', () => {
    const latest = latestInstagramPost(instagram.items);
    expect(latest?.id).toBe('902_1');
    expect(parseInstagramPost(latest).images).toEqual(['https://example.com/menu1.jpg', 'https://example.com/menu2.jpg']);
  });
  it('uses the account feed then fetches the selected post detail', async () => {
    const info = vi.fn().mockResolvedValue(instagram.items[1]);
    const ig = {
      session: { auth: { userId: '1' } }, user: { infoByUsername: vi.fn().mockResolvedValue({ pk: '2' }) },
      feed: { user: vi.fn().mockResolvedValue(instagram) }, media: { info },
    } as unknown as IgFlare;
    expect((await new InstagramAdapter(async () => ig).scrape(source))?.externalId).toBe('902_1');
    expect(info).toHaveBeenCalledWith('902_1');
  });
  it('loads Kakao through a headless page using a fixed HTML/response fixture', async () => {
    const adapter = new KakaoAdapter(async () => {
      const browser = await chromium.launch();
      const original = browser.newPage.bind(browser);
      vi.spyOn(browser, 'newPage').mockImplementation(async (options) => {
        const page = await original(options);
        await page.route('https://pf.kakao.com/**', (route) => route.request().url().includes('/rocket-web/')
          ? route.fulfill({ json: kakao })
          : route.fulfill({ contentType: 'text/html', body: readFileSync(resolve('apps/api/test/fixtures/kakao.html'), 'utf8') }));
        return page;
      });
      return browser;
    });
    expect((await adapter.scrape(source))?.externalId).toBe('115309323');
  });
});
