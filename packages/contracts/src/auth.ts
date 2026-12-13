import type { UserProfile } from './user.js';

export interface EmailRequest {
  email: string;
}

export interface EmailCodeVerification extends EmailRequest {
  code: string;
}

export interface VerificationResult {
  verificationToken: string;
}

export interface SignupCompletion {
  verificationToken: string;
  nickname: string;
  password: string;
}

export interface LoginCredentials extends EmailRequest {
  password: string;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export interface AuthResult {
  user: UserProfile;
  tokens: AuthTokenPair;
}

export interface RefreshTokensRequest {
  refreshToken: string;
}

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}

export interface PasswordResetCompletion {
  verificationToken: string;
  newPassword: string;
}

export interface UserRecoveryCompletion extends PasswordResetCompletion {
}

export interface AdminUserPurge {
  withdrawnBefore: string;
  limit?: number;
  cursor?: string;
}

export interface UserPurgeResult {
  deletedCount: number;
  nextCursor: string | null;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
}
