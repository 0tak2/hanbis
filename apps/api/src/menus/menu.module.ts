import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { HanbiModule } from '../hanbis/hanbi.module.js';
import { MenuPersistenceModule } from './menu-persistence.module.js';
import { OgPersistenceModule } from '../og/og-persistence.module.js';
import { MenuService } from './menu.service.js';
import { MenuController } from './menu.controller.js';
import { MenuAdminController } from './menu-admin.controller.js';
import { TodayMenuController } from './today-menu.controller.js';

@Module({
  imports: [AuthModule, DatabaseModule, HanbiModule, MenuPersistenceModule, OgPersistenceModule],
  providers: [MenuService],
  controllers: [MenuController, MenuAdminController, TodayMenuController],
})
export class MenuModule {
}
