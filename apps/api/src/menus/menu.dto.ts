import type { DailyMenu, MenuInput, MenuOg, MenuPage } from '@hanbis/contracts/menu';
import { z } from 'zod';
import { dateSchema, httpUrlSchema, idSchema } from '../common/validation.js';

export const menuSchema = z.object({
  items: z.array(z.string().trim().min(1).max(200)).min(1).max(100),
  sourceUrl: httpUrlSchema,
  publishedAt: z.iso.datetime({ offset: true }).nullable().default(null),
  photoUrls: z.array(httpUrlSchema).max(20).default([]),
}).strict();

export function createMenuSchema(cdnBaseUrl: string)
{
  const cdn = new URL(`${cdnBaseUrl.replace(/\/$/, '')}/`);
  return menuSchema.extend({ photoUrls: z.array(httpUrlSchema.refine((value) =>
  {
    const url = new URL(value);
    return url.origin === cdn.origin && url.pathname.startsWith(`${cdn.pathname}food-photos/`) && !url.search && !url.hash;
  })).max(20).default([]) });
}

export const dailyMenuSchema = menuSchema.extend({
  id: idSchema, hanbiId: idSchema, mealDate: dateSchema,
  createdAt: z.iso.datetime({ offset: true }), updatedAt: z.iso.datetime({ offset: true }),
  ogImageUrl: httpUrlSchema.nullable(),
});
export const menuPageSchema = z.object({ items: z.array(dailyMenuSchema), nextCursor: z.string().nullable() });
export const menuOgSchema = z.object({ imageUrl: httpUrlSchema.nullable(), width: z.number().int().positive(), height: z.number().int().positive() });

export interface MenuInputDto extends MenuInput, z.infer<typeof menuSchema> {}
export interface DailyMenuDto extends DailyMenu, z.infer<typeof dailyMenuSchema> {}
export interface MenuPageDto extends MenuPage, z.infer<typeof menuPageSchema> {}
export interface MenuOgDto extends MenuOg, z.infer<typeof menuOgSchema> {}
