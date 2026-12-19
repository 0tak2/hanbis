import type {
  EmailCodeVerification,
  EmailRequest,
  LoginCredentials,
  PasswordResetCompletion,
  RefreshTokensRequest,
  SignupCompletion,
} from '@hanbis/contracts/auth';
import { currentPasswordSchema, emailSchema, nicknameSchema, newPasswordSchema } from '../common/auth-validation.js';
import { z } from 'zod';

export const emailRequestSchema = z.strictObject({ email: emailSchema });
export const emailCodeVerificationSchema = z.strictObject({ email: emailSchema, code: z.string().regex(/^[A-Za-z0-9_-]{22}$/) });
export const signupCompletionSchema = z.strictObject({
  verificationToken: z.string().min(32).max(256),
  nickname: nicknameSchema,
  password: newPasswordSchema,
});
export const loginCredentialsSchema = z.strictObject({ email: emailSchema, password: currentPasswordSchema });
export const refreshTokensSchema = z.strictObject({ refreshToken: z.string().min(32).max(8192) });
export const passwordResetCompletionSchema = z.strictObject({ verificationToken: z.string().min(32).max(256), newPassword: newPasswordSchema });

export interface EmailRequestDto extends EmailRequest, z.infer<typeof emailRequestSchema> {}
export interface EmailCodeVerificationDto extends EmailCodeVerification, z.infer<typeof emailCodeVerificationSchema> {}
export interface SignupCompletionDto extends SignupCompletion, z.infer<typeof signupCompletionSchema> {}
export interface LoginCredentialsDto extends LoginCredentials, z.infer<typeof loginCredentialsSchema> {}
export interface RefreshTokensDto extends RefreshTokensRequest, z.infer<typeof refreshTokensSchema> {}
export interface PasswordResetCompletionDto extends PasswordResetCompletion, z.infer<typeof passwordResetCompletionSchema> {}
