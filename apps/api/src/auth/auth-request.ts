import type { Request } from 'express';

export interface AuthContext {
  userId: string;
  authVersion: number;
  sessionId: string;
}

export type AuthenticatedRequest = Request & { auth: AuthContext };
