import { Module } from '@nestjs/common';
import { AdminApiKeyGuard } from './admin-api-key.guard.js';

@Module({
  providers: [AdminApiKeyGuard],
  exports: [AdminApiKeyGuard],
})
export class AuthModule {
}
