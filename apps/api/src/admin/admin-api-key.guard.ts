import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';

@Injectable()
export class AdminApiKeyGuard implements CanActivate
{
  private readonly expected: Buffer;

  constructor(config: ConfigService<Configuration, true>)
  {
    this.expected = createHash('sha256').update(config.get('ADMIN_API_KEY', { infer: true })).digest();
  }

  canActivate(context: ExecutionContext): boolean
  {
    const key = context.switchToHttp().getRequest<Request>().headers['x-admin-api-key'];
    if (typeof key !== 'string' || !timingSafeEqual(createHash('sha256').update(key).digest(), this.expected))
    {
      throw new UnauthorizedException('관리자 인증이 필요합니다.');
    }
    return true;
  }
}
