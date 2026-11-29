import type { ScrapeSource } from '@prisma/client';
import { chromium, type Browser } from 'playwright';
import { z } from 'zod';
import { scrapedPostSchema, type ScrapedPost, type ScraperAdapter } from './types';

const postSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  published_at: z.number().positive().nullish(),
  created_at: z.number().positive().nullish(),
  permalink: z.url(),
  title: z.string().optional(),
  contents: z.array(z.object({ text: z.string().optional() }).passthrough()).optional(),
  media: z.array(z.object({ type: z.string(), url: z.url().optional() }).passthrough()).default([]),
});

export function parseKakaoPosts(payload: unknown): ScrapedPost | null {
  // Preserve visual order, including a pinned first post: the requirement is the top post.
  const { items } = z.object({ items: z.array(z.unknown()) }).parse(payload);
  if (!items.length) return null;
  const post = postSchema.parse(items[0]);
  return scrapedPostSchema.parse({
    externalId: post.id,
    sourceUrl: post.permalink.replace(/^http:/, 'https:'),
    publishedAt: post.published_at || post.created_at ? new Date((post.published_at ?? post.created_at)!) : null,
    caption: [post.title, ...(post.contents ?? []).map((c) => c.text)].filter(Boolean).join('\n') || null,
    images: post.media.filter((m) => m.type === 'image' && m.url).map((m) => m.url!),
  });
}

export function launchKakaoBrowser(): Promise<Browser> {
  // Avoid SELinux execheap denials when V8 allocates executable memory in Podman.
  return chromium.launch({ headless: true, args: ['--js-flags=--jitless'] });
}

export class KakaoAdapter implements ScraperAdapter {
  readonly type = 'kakao_channel';
  constructor(private readonly launch: () => Promise<Browser> = launchKakaoBrowser) {}

  async scrape(source: ScrapeSource): Promise<ScrapedPost | null> {
    const url = new URL(source.url);
    if (url.hostname !== 'pf.kakao.com' || !/^\/_\w+\/posts\/?$/.test(url.pathname)) {
      throw new Error('카카오 소스 URL은 https://pf.kakao.com/_채널ID/posts 형식이어야 합니다.');
    }
    const channel = url.pathname.split('/')[1];
    const browser = await this.launch();
    try {
      const page = await browser.newPage({ locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
      const response = page.waitForResponse((res) => {
        const received = new URL(res.url());
        return received.hostname === 'pf.kakao.com' &&
          received.pathname === `/rocket-web/web/v2/profiles/${channel}/posts`;
      }, { timeout: 30_000 });
      // Install the response listener before navigation; avoid an unhandled timeout if goto fails.
      const [posts] = await Promise.all([response, page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 30_000 })]);
      if (!posts.ok()) throw new Error(`카카오 게시물 조회 실패: HTTP ${posts.status()}`);
      return parseKakaoPosts(await posts.json());
    } finally { await browser.close(); }
  }
}
