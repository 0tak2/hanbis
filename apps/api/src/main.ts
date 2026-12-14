import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from './config.js';
import { setApiPrefix } from './common/api-prefix.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  setApiPrefix(app);
  app.enableShutdownHooks();
  const configuration = app.get(ConfigService<Configuration, true>);
  if (configuration.get('NODE_ENV', { infer: true }) === 'production') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }
  await app.listen(configuration.get('PORT', { infer: true }), '0.0.0.0');
}
await bootstrap();
