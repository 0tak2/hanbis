import type { UserProfile } from './user.js';

export interface EmailRequest {
  email: string;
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

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
}
