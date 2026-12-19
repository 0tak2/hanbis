import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

@Injectable()
export class PrivateNoStoreMiddleware implements NestMiddleware {
  use(_request: Request, response: Response, next: NextFunction) {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Pragma', 'no-cache');
    response.setHeader('Expires', '0');
    next();
  }
}

@Injectable()
export class OptionalAuthNoStoreMiddleware extends PrivateNoStoreMiddleware {
  override use(request: Request, response: Response, next: NextFunction) {
    response.vary('Authorization');
    if (request.headers.authorization === undefined) {
      next();
      return;
    }
    super.use(request, response, next);
  }
}
