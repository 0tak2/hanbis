import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { MenuPost as DbPost, MenuImage as DbImage } from '@prisma/client';
import type { Hanbi, MenuPage, MenuPost, TodayResponse } from '@hanbis/contracts';
import { z } from 'zod';
import { Database } from './db';
import { koreaDate } from './time';

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
const cursorSchema = z.object({ id: z.uuid(), mealDate: dateSchema.nullable(), createdAt: z.iso.datetime() });

export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException('잘못된 요청 형식입니다.');
  return result.data;
}

export function serializePost(post: DbPost & { images: DbImage[] }): MenuPost {
  return {
    id: post.id, sourceUrl: post.sourceUrl, publishedAt: post.publishedAt?.toISOString() ?? null, scrapedAt: post.createdAt.toISOString(),
    mealDate: post.mealDate?.toISOString().slice(0, 10) ?? null, mealDateStatus: post.mealDateStatus,
    mealDateBasis: post.mealDateBasis, caption: post.caption,
    images: post.images.map((image) => ({
      id: image.id, position: image.position, url: `/media/${image.id}`,
      ocrStatus: image.ocrStatus, ocrText: image.ocrText,
    })),
  };
}

export function decodeCursor(cursor: string) {
  try {
    if (cursor.length > 1000) throw new Error();
    return validate(cursorSchema, JSON.parse(Buffer.from(cursor, 'base64url').toString()));
  } catch { throw new BadRequestException('잘못된 페이지 커서입니다.'); }
}

@Injectable()
export class MenuQueries {
  constructor(@Inject(Database) private readonly db: Database) {}

  async today(requestedDate?: string): Promise<TodayResponse> {
    const date = validate(dateSchema, requestedDate ?? koreaDate());
    const hanbis = await this.db.hanbi.findMany({
      where: { active: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: { sources: { include: { posts: {
        where: { mealDate: new Date(`${date}T00:00:00Z`), mealDateStatus: 'CONFIRMED', images: { some: {} } },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        include: { images: { orderBy: { position: 'asc' } } },
      } } } },
    });
    return { date, hanbis: hanbis.map((hanbi) => ({
      id: hanbi.id, name: hanbi.name,
      menus: hanbi.sources.flatMap((source) => source.posts).sort((a, b) =>
        (b.publishedAt ?? b.createdAt).getTime() - (a.publishedAt ?? a.createdAt).getTime() || b.id.localeCompare(a.id),
      ).map(serializePost),
    })) };
  }

  async hanbi(id: string): Promise<Hanbi> {
    validate(z.uuid(), id);
    const hanbi = await this.db.hanbi.findFirst({ where: { id, active: true }, select: { id: true, name: true } });
    if (!hanbi) throw new NotFoundException('한뷔를 찾을 수 없습니다.');
    return hanbi;
  }

  async history(id: string, cursor?: string, requestedLimit?: string): Promise<MenuPage> {
    await this.hanbi(id);
    const limit = validate(z.coerce.number().int().min(1).max(50), requestedLimit ?? 20);
    const decoded = cursor ? decodeCursor(cursor) : null;
    const mealDate = decoded?.mealDate ? new Date(`${decoded.mealDate}T00:00:00Z`) : null;
    const createdAt = decoded ? new Date(decoded.createdAt) : undefined;
    const posts = await this.db.menuPost.findMany({
      where: {
        source: { hanbiId: id }, images: { some: {} },
        ...(decoded ? { OR: [
          ...(mealDate ? [{ mealDate: { lt: mealDate } }, { mealDate: null }] : []),
          { mealDate, createdAt: { lt: createdAt } },
          { mealDate, createdAt, id: { lt: decoded.id } },
        ] } : {}),
      },
      orderBy: [{ mealDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' }], take: limit + 1,
      include: { images: { orderBy: { position: 'asc' } } },
    });
    const items = posts.slice(0, limit).map(serializePost);
    const last = posts.slice(0, limit).at(-1);
    return { items, nextCursor: posts.length > limit && last ? Buffer.from(JSON.stringify({
      id: last.id, mealDate: last.mealDate?.toISOString().slice(0, 10) ?? null, createdAt: last.createdAt.toISOString(),
    })).toString('base64url') : null };
  }
}
