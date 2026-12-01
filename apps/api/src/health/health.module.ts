import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { HealthService } from './health.service.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [DatabaseModule],
  providers: [HealthService],
  controllers: [HealthController],
})
export class HealthModule {
}
