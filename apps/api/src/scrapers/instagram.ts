import { Injectable } from '@nestjs/common';
import type { ScrapeSource } from '@prisma/client';
import { FileSessionStore, IgFlare, type Media } from 'igflare';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { settings } from '../config';
import { scrapedPostSchema, type ScrapedPost, type ScraperAdapter } from './types';

const photo = z.object({
  media_type: z.number().optional(),
  image_versions2: z.object({ candidates: z.array(z.object({
    url: z.url(), width: z.number().default(0), height: z.number().default(0),
  })) }).optional(),
});
const media = photo.extend({
  id: z.string().min(1),
  code: z.string().min(1),
  taken_at: z.number().positive().nullish(),
  caption: z.object({ text: z.string().optional() }).nullable().optional(),
  carousel_media: z.array(photo).optional(),
});

export function latestInstagramPost(items: readonly Media[]): Media | null {
  if (!items.length) return null;
  // When metadata is absent, use the first unpinned item in the user feed, then the detail response.
  if (items.some((item) => !item.taken_at || !Number.isFinite(item.taken_at))) {
    return items.find((item) => item.is_pinned !== true) ?? items[0];
  }
  return [...items].sort((a, b) => b.taken_at! - a.taken_at!)[0];
}

export function parseInstagramPost(payload: unknown): ScrapedPost {
  const post = media.parse(payload);
  const photos = post.carousel_media ?? [post];
  return scrapedPostSchema.parse({
    externalId: post.id,
    sourceUrl: `https://www.instagram.com/p/${post.code}/`,
    publishedAt: post.taken_at ? new Date(post.taken_at * 1000) : null,
    caption: post.caption?.text ?? null,
    images: photos.filter((p) => p.media_type !== 2).flatMap((p) => {
      const candidates = [...(p.image_versions2?.candidates ?? [])];
      candidates.sort((a, b) => b.width * b.height - a.width * a.height);
      return candidates[0] ? [candidates[0].url] : [];
    }),
  });
}

@Injectable()
export class InstagramClient {
  async get(): Promise<IgFlare> {
    await mkdir(dirname(settings.INSTAGRAM_SESSION_PATH), { recursive: true });
    // Reload saved sessions so an interactive CLI refresh takes effect without restarting the API.
    // The registry holds a global session lock throughout each scrape/login operation.
    return IgFlare.fromStore(new FileSessionStore(settings.INSTAGRAM_SESSION_PATH), { retry: false });
  }
}

export class InstagramAdapter implements ScraperAdapter {
  readonly type = 'instagram';
  constructor(private readonly getClient: () => Promise<IgFlare>) {}

  async scrape(source: ScrapeSource): Promise<ScrapedPost | null> {
    const config = z.object({ username: z.string().regex(/^[\w.]+$/) }).parse(source.config);
    const ig = await this.getClient();
    if (!ig.session.auth.userId) throw new Error('Instagram 세션이 없습니다. instagram:login으로 먼저 로그인하세요.');
    try {
      const user = await ig.user.infoByUsername(config.username);
      if (!user.pk) throw new Error('사용자 ID가 없습니다.');
      // The first user-feed page includes pinned and recent posts. Rank by taken_at, not grid order.
      const page = await ig.feed.user(String(user.pk));
      const latest = latestInstagramPost(page.items);
      if (!latest) return null;
      if (!latest.id) throw new Error('게시물 ID가 없습니다.');
      return parseInstagramPost(await ig.media.info(latest.id));
    } catch (error) {
      const name = error instanceof Error ? error.name : 'UnknownError';
      throw new Error(`Instagram 수집 실패(${name}). 세션·대상 계정을 확인하고 필요하면 instagram:login을 실행하세요.`);
    }
  }
}
