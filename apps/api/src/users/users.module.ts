import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrivateNoStoreMiddleware } from '../common/private-no-store.middleware.js';
import { DatabaseModule } from '../database/database.module.js';
import { UsersPersistenceModule } from './users-persistence.module.js';
import { UsersAdminController } from './users-admin.controller.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { HanbiModule } from '../hanbis/hanbi.module.js';
import { UserHanbiLikesController } from './user-hanbi-likes.controller.js';
import { UserHanbiLikesService } from './user-hanbi-likes.service.js';
import { UserHanbiLikesJoinRepository } from './user-hanbi-likes.join-repository.js';

@Module({
  imports: [AuthModule, DatabaseModule, UsersPersistenceModule, HanbiModule],
  providers: [UsersService, UserHanbiLikesService, UserHanbiLikesJoinRepository],
  controllers: [UsersController, UsersAdminController, UserHanbiLikesController],
})
export class UsersModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PrivateNoStoreMiddleware).forRoutes(UsersController, UsersAdminController, UserHanbiLikesController);
  }
}
