import type { UserProfile, UserProfileUpdate } from '@hanbis/contracts/user';
import type { AdminUserPurge, PasswordChange, UserPurgeResult } from '@hanbis/contracts/auth';
import { z } from 'zod';
import { idSchema } from '../common/validation.js';
import { currentPasswordSchema, emailSchema, newPasswordSchema, nicknameSchema } from '../common/auth-validation.js';

export const userProfileSchema = z.object({
  id: idSchema,
  email: emailSchema,
  nickname: nicknameSchema,
  emailVerifiedAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export const userProfileUpdateSchema = z.object({ nickname: nicknameSchema }).strict();
export const passwordChangeSchema = z.strictObject({ currentPassword: currentPasswordSchema, newPassword: newPasswordSchema });
export const withdrawSchema = z.strictObject({ currentPassword: currentPasswordSchema });
export const adminUserPurgeSchema = z.object({
  withdrawnBefore: z.iso.datetime({ offset: true }),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  cursor: idSchema.optional(),
}).strict();
export const userPurgeResultSchema = z.object({ deletedCount: z.number().int().nonnegative(), nextCursor: idSchema.nullable() });

export interface UserProfileDto extends UserProfile, z.infer<typeof userProfileSchema> {
}

export interface UserProfileUpdateDto extends UserProfileUpdate, z.infer<typeof userProfileUpdateSchema> {
}

export interface PasswordChangeDto extends PasswordChange, z.infer<typeof passwordChangeSchema> {
}

export interface AdminUserPurgeDto extends AdminUserPurge, z.infer<typeof adminUserPurgeSchema> {
}

export interface UserPurgeResultDto extends UserPurgeResult, z.infer<typeof userPurgeResultSchema> {
}
