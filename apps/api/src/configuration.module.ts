import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { validateConfiguration } from './config.js';

@Module({
  imports: [ConfigModule.forRoot({
    isGlobal: true,
    cache: true,
    envFilePath: [resolve(import.meta.dirname, '../../../.env'), '.env'],
    validate: validateConfiguration,
  })],
})
export class ConfigurationModule
{
}
