import type { Hanbi, HanbiInput, TodayResponse } from '@hanbis/contracts/hanbi';
import { z } from 'zod';
import { dateSchema, idSchema } from '../common/validation.js';
import { dailyMenuSchema } from '../menus/menu.dto.js';

const fields = {
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500).nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  businessDays: z.array(z.number().int().min(0).max(6)).max(7)
    .refine((days) => new Set(days).size === days.length).nullable(),
  businessHours: z.string().trim().max(1000).nullable(),
  isClosed: z.boolean(),
};
export const hanbiSchema = z.object({
  ...fields, address: fields.address.default(null), latitude: fields.latitude.default(null),
  longitude: fields.longitude.default(null), businessDays: fields.businessDays.default(null),
  businessHours: fields.businessHours.default(null), isClosed: fields.isClosed.default(false),
}).strict();
// 부분 수정에서 생략된 필드에는 생성 기본값을 적용하지 않는다.
export const patchHanbiSchema = z.object(fields).partial().strict().refine((value) => Object.keys(value).length > 0);
export const coordinatesSchema = hanbiSchema.refine((value) => (value.latitude === null) === (value.longitude === null));
export const hanbiResponseSchema = hanbiSchema.extend({ id: idSchema });
export const hanbiTodaySchema = hanbiResponseSchema.extend({ menu: dailyMenuSchema.nullable() });
export const todayResponseSchema = z.object({ date: dateSchema,
  hanbis: z.array(hanbiTodaySchema.extend({ isLiked: z.boolean() })) });

export interface CreateHanbiDto extends HanbiInput, z.infer<typeof hanbiSchema> {}
export interface PatchHanbiDto extends Partial<HanbiInput>, z.infer<typeof patchHanbiSchema> {}
export interface HanbiDto extends Hanbi, z.infer<typeof hanbiResponseSchema> {}
export interface TodayResponseDto extends TodayResponse, z.infer<typeof todayResponseSchema> {}
