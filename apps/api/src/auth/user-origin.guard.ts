import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Configuration } from '../config.js';

@Injectable()
export class UserOriginGuard implements CanActivate {
  private readonly expectedOrigin: string;

  constructor(config: ConfigService<Configuration, true>) {
    this.expectedOrigin = new URL(config.get('SITE_URL', { infer: true })).origin;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.headers.origin !== this.expectedOrigin) {
      throw new ForbiddenException('요청 출처를 확인할 수 없습니다.');
    }
    const methodHasBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
      && (Number(request.headers['content-length'] ?? 0) > 0 || typeof request.headers['transfer-encoding'] === 'string');
    if (methodHasBody && !request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
      throw new ForbiddenException('JSON 형식으로 요청해 주세요.');
    }
    return true;
  }
}
