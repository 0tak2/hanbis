import type { HanbiLikePage } from '@hanbis/contracts/hanbi';
import { z } from 'zod';
import { idSchema } from '../common/validation.js';
import { hanbiTodaySchema } from '../hanbis/hanbi.dto.js';

export const hanbiLikePageQuerySchema = z.object({
  cursor: idSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const hanbiLikePageSchema = z.object({
  items: z.array(hanbiTodaySchema),
  nextCursor: idSchema.nullable(),
});

export interface HanbiLikePageDto extends HanbiLikePage, z.infer<typeof hanbiLikePageSchema> {}
