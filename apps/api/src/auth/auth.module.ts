import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { PrivateNoStoreMiddleware } from '../common/private-no-store.middleware.js';
import { UsersPersistenceModule } from '../users/users-persistence.module.js';
import { AdminApiKeyGuard } from './admin-api-key.guard.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { OptionalAccessTokenGuard } from './optional-access-token.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthEmailService } from './auth-email.service.js';
import { AuthPasswordService } from './auth-password.service.js';
import { AuthRedisStore } from './auth-redis.store.js';
import { AuthService } from './auth.service.js';
import { AuthTokenService } from './auth-token.service.js';
import { UserOriginGuard } from './user-origin.guard.js';

@Module({
  imports: [DatabaseModule, UsersPersistenceModule],
  providers: [AdminApiKeyGuard, AccessTokenGuard, OptionalAccessTokenGuard, AuthEmailService, AuthPasswordService, AuthRedisStore, AuthService, AuthTokenService, UserOriginGuard],
  controllers: [AuthController],
  exports: [AccessTokenGuard, OptionalAccessTokenGuard, AdminApiKeyGuard, AuthPasswordService, AuthRedisStore, AuthTokenService, UserOriginGuard],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PrivateNoStoreMiddleware).forRoutes(AuthController);
  }
}
