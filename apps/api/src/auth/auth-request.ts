import type { Request } from 'express';
import { ForbiddenException } from '@nestjs/common';
import { idSchema, validate } from '../common/validation.js';

export interface AuthContext {
  userId: string;
  securityStamp: number;
  sessionId: string;
}

export type AuthenticatedRequest = Request & { auth: AuthContext };
export type OptionallyAuthenticatedRequest = Request & { auth?: AuthContext };

export function requireOwnUserId(id: string, request: AuthenticatedRequest): bigint {
  const userId = BigInt(validate(idSchema, id));
  if (userId.toString() !== request.auth.userId) {
    throw new ForbiddenException('다른 사용자의 정보에는 접근할 수 없습니다.');
  }
  return userId;
}
