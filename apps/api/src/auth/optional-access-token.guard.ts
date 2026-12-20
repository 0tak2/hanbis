import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AccessTokenGuard } from './access-token.guard.js';

@Injectable()
export class OptionalAccessTokenGuard implements CanActivate {
  constructor(private readonly accessTokenGuard: AccessTokenGuard) {
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    return request.headers.authorization === undefined || await this.accessTokenGuard.canActivate(context);
  }
}
