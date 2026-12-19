import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from './config.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const configuration = app.get(ConfigService<Configuration, true>);
  if (configuration.get('NODE_ENV', { infer: true }) === 'production') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  } else {
    app.enableCors({
      origin: new URL(configuration.get('SITE_URL', { infer: true })).origin,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    });
  }
  await app.listen(configuration.get('PORT', { infer: true }), '0.0.0.0');
}
await bootstrap();
