import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrivateNoStoreMiddleware } from '../common/private-no-store.middleware.js';
import { UsersPersistenceModule } from './users-persistence.module.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [AuthModule, UsersPersistenceModule],
  providers: [UsersService],
  controllers: [UsersController],
})
export class UsersModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PrivateNoStoreMiddleware).forRoutes(UsersController);
  }
}
