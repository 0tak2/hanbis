import type { ScrapeSource } from '@prisma/client';
import { z } from 'zod';

export const scrapedPostSchema = z.object({
  externalId: z.string().min(1),
  sourceUrl: z.url(),
  publishedAt: z.date().nullable(),
  caption: z.string().nullable(),
  images: z.array(z.url()),
});

export type ScrapedPost = z.infer<typeof scrapedPostSchema>;

export interface ScraperAdapter {
  readonly type: string;
  scrape(source: ScrapeSource): Promise<ScrapedPost | null>;
}
