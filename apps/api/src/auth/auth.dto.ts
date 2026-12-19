import type { EmailCodeVerification, EmailRequest, LoginCredentials, RefreshTokensRequest, SignupCompletion } from '@hanbis/contracts/auth';
import { z } from 'zod';
import { emailSchema, newPasswordSchema, nicknameSchema } from '../common/auth-validation.js';

export const emailRequestSchema = z.strictObject({ email: emailSchema });
export const emailCodeVerificationSchema = z.strictObject({ email: emailSchema, code: z.string().regex(/^[A-Za-z0-9_-]{22}$/) });
export const signupCompletionSchema = z.strictObject({
  verificationToken: z.string().min(32).max(256),
  nickname: nicknameSchema,
  password: newPasswordSchema,
});
export const loginCredentialsSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(1024),
});
export const refreshTokensSchema = z.strictObject({ refreshToken: z.string().min(32).max(8192) });

export interface EmailRequestDto extends EmailRequest, z.infer<typeof emailRequestSchema> {}
export interface EmailCodeVerificationDto extends EmailCodeVerification, z.infer<typeof emailCodeVerificationSchema> {}
export interface SignupCompletionDto extends SignupCompletion, z.infer<typeof signupCompletionSchema> {}
export interface LoginCredentialsDto extends LoginCredentials, z.infer<typeof loginCredentialsSchema> {}
export interface RefreshTokensDto extends RefreshTokensRequest, z.infer<typeof refreshTokensSchema> {}
