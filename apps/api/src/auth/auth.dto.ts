import type { LoginCredentials, RefreshTokensRequest } from '@hanbis/contracts/auth';
import { z } from 'zod';
import { emailSchema, newPasswordSchema, nicknameSchema } from '../common/auth-validation.js';

export const signupSchema = z.strictObject({
  email: emailSchema,
  nickname: nicknameSchema,
  password: newPasswordSchema,
});
export const loginCredentialsSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(1024),
});
export const refreshTokensSchema = z.strictObject({ refreshToken: z.string().min(32).max(8192) });

export interface SignupDto extends z.infer<typeof signupSchema> {}
export interface LoginCredentialsDto extends LoginCredentials, z.infer<typeof loginCredentialsSchema> {}
export interface RefreshTokensDto extends RefreshTokensRequest, z.infer<typeof refreshTokensSchema> {}
