import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Database } from './db';
import { koreaDate } from './time';

export interface DateEvidence {
  source: string;
  matched: string;
  date: string;
}

function calendarDate(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function extractDates(text: string, reference: Date, source: string): DateEvidence[] {
  // Explicit year/month/day, or month/day. Never interpret collection/publication timestamps as meals.
  const pattern = /(?<!\d)(?:(20\d{2})\s*(?:년\s*|[.\-/]\s*))?(\d{1,2})\s*(?:월\s*|[.\-/]\s*)(\d{1,2})\s*일?(?!\d)/g;
  const year = Number(koreaDate(reference).slice(0, 4));
  const referenceDay = new Date(`${koreaDate(reference)}T00:00:00Z`).getTime();
  const evidence: DateEvidence[] = [];
  for (const match of text.matchAll(pattern)) {
    const [, explicitYear, month, day] = match;
    const years = explicitYear ? [Number(explicitYear)] : [year - 1, year, year + 1];
    const candidates = years.map((candidate) => calendarDate(candidate, Number(month), Number(day)))
      .filter((date): date is string => date !== null)
      .sort((a, b) => Math.abs(new Date(a).getTime() - referenceDay) - Math.abs(new Date(b).getTime() - referenceDay));
    if (candidates[0]) evidence.push({ source, matched: match[0].trim(), date: candidates[0] });
  }
  return evidence;
}

export function resolveMealDate(samples: { source: string; text: string }[], publishedAt: Date | null, scrapedAt = new Date()) {
  const evidence = samples.flatMap((sample) => extractDates(sample.text, publishedAt ?? scrapedAt, sample.source));
  const dates = [...new Set(evidence.map((item) => item.date))];
  if (!dates.length) {
    const date = koreaDate(publishedAt ?? scrapedAt);
    const basis = publishedAt ? 'SOURCE_METADATA' as const : 'SCRAPED_AT' as const;
    return {
      mealDate: new Date(`${date}T00:00:00Z`), mealDateStatus: 'CONFIRMED' as const, mealDateBasis: basis,
      mealDateEvidence: [{ source: basis, matched: (publishedAt ?? scrapedAt).toISOString(), date }],
    };
  }
  return {
    mealDate: dates.length === 1 ? new Date(`${dates[0]}T00:00:00Z`) : null,
    mealDateStatus: dates.length === 1 ? 'CONFIRMED' as const : 'CONFLICT' as const,
    mealDateBasis: dates.length === 1 ? 'CONTENT' as const : null,
    mealDateEvidence: evidence,
  };
}

@Injectable()
export class MealDates {
  constructor(@Inject(Database) private readonly db: Database) {}

  async refresh(postId: string) {
    const identity = await this.db.menuPost.findUnique({ where: { id: postId }, select: { sourceId: true } });
    if (!identity) return;
    return this.db.withLock(`hanbis:source:${identity.sourceId}`, async () => {
      const post = await this.db.menuPost.findUnique({ where: { id: postId }, include: { images: true } });
      if (!post) return;
      // The source lock excludes in-flight downloads. Failed attachments must not block date fallbacks forever.
      const pending = post.images.some((image) =>
        image.ocrStatus === 'PENDING' || image.ocrStatus === 'PROCESSING');
      const result = pending ? { mealDate: null, mealDateStatus: 'PENDING' as const, mealDateBasis: null, mealDateEvidence: [] }
        : resolveMealDate([
          { source: 'caption', text: post.caption ?? '' },
          ...post.images.filter((image) => image.ocrStatus === 'SUCCEEDED').map((image) => ({ source: `image:${image.id}`, text: image.ocrText ?? '' })),
        ], post.publishedAt, post.createdAt);
      await this.db.menuPost.update({ where: { id: postId }, data: {
        ...result, mealDateEvidence: result.mealDateEvidence as unknown as Prisma.InputJsonValue,
      } });
    });
  }

  async refreshPending() {
    const posts = await this.db.menuPost.findMany({ where: { mealDateStatus: 'PENDING' }, select: { id: true } });
    for (const post of posts) await this.refresh(post.id);
  }
}
