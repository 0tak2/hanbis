import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { MenuPersistenceModule } from '../menus/menu-persistence.module.js';
import { OgPersistenceModule } from '../og/og-persistence.module.js';
import { HanbiRepository } from './hanbi.repository.js';
import { HanbiReadJoinRepository } from './hanbi-read.join-repository.js';
import { HanbiBusinessDayRepository } from './hanbi-business-day.repository.js';
import { HanbiService } from './hanbi.service.js';
import { HanbiController } from './hanbi.controller.js';
import { HanbiAdminController } from './hanbi-admin.controller.js';

@Module({
  imports: [AuthModule, DatabaseModule, MenuPersistenceModule, OgPersistenceModule],
  providers: [HanbiRepository, HanbiReadJoinRepository, HanbiBusinessDayRepository, HanbiService],
  controllers: [HanbiController, HanbiAdminController],
  exports: [HanbiRepository, HanbiReadJoinRepository],
})
export class HanbiModule {
}
