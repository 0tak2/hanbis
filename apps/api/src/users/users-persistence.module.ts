import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { UsersRepository } from './users.repository.js';
import { UserHanbiLikeRepository } from './user-hanbi-like.repository.js';

@Module({
  imports: [DatabaseModule],
  providers: [UsersRepository, UserHanbiLikeRepository],
  exports: [UsersRepository, UserHanbiLikeRepository],
})
export class UsersPersistenceModule {
}
