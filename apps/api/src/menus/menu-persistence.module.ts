import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { DailyMenuRepository } from './daily-menu.repository.js';
import { DailyMenuItemRepository } from './daily-menu-item.repository.js';
import { DailyMenuPhotoRepository } from './daily-menu-photo.repository.js';
import { MenuReadJoinRepository } from './menu-read.join-repository.js';
import { TodayMenuJoinRepository } from './today-menu.join-repository.js';

@Module({
  imports: [DatabaseModule],
  providers: [DailyMenuRepository, DailyMenuItemRepository, DailyMenuPhotoRepository, MenuReadJoinRepository, TodayMenuJoinRepository],
  exports: [DailyMenuRepository, DailyMenuItemRepository, DailyMenuPhotoRepository, MenuReadJoinRepository, TodayMenuJoinRepository],
})
export class MenuPersistenceModule
{
}
