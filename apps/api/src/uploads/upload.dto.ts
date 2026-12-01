import type { PresignedUpload, PresignInput } from '@hanbis/contracts/upload';
import { z } from 'zod';
import { httpUrlSchema } from '../common/validation.js';

export const presignSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  size: z.number().int().min(1).max(20 * 1024 * 1024),
}).strict();
export const presignedUploadSchema = z.object({ uploadUrl: httpUrlSchema, cdnUrl: httpUrlSchema,
  headers: z.record(z.string(), z.string()), expiresAt: z.iso.datetime({ offset: true }) });
export interface PresignInputDto extends PresignInput, z.infer<typeof presignSchema> {}
export interface PresignedUploadDto extends PresignedUpload, z.infer<typeof presignedUploadSchema> {}
