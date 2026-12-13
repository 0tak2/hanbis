import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrivateNoStoreMiddleware } from '../common/private-no-store.middleware.js';
import { DatabaseModule } from '../database/database.module.js';
import { UsersPersistenceModule } from './users-persistence.module.js';
import { UsersAdminController } from './users-admin.controller.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, UsersPersistenceModule],
  providers: [UsersService],
  controllers: [UsersController, UsersAdminController],
})
export class UsersModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PrivateNoStoreMiddleware).forRoutes(UsersController, UsersAdminController);
  }
}
