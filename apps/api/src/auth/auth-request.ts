import type { Request } from 'express';

export interface AuthContext {
  userId: string;
  securityStamp: number;
  sessionId: string;
}

export type AuthenticatedRequest = Request & { auth: AuthContext };
