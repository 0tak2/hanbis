import 'reflect-metadata';
import './env';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { settings } from './config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(settings.PORT, '0.0.0.0');
}
bootstrap().catch((error) => { console.error(error); process.exitCode = 1; });
