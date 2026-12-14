import { RequestMethod, type INestApplication } from '@nestjs/common';

export function setApiPrefix(app: INestApplication): void {
  app.setGlobalPrefix('api/v1', {
    exclude: [{ path: 'health', method: RequestMethod.ALL }],
  });
}
