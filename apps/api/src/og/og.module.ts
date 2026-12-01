import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { HanbiModule } from '../hanbis/hanbi.module.js';
import { MenuPersistenceModule } from '../menus/menu-persistence.module.js';
import { OgPersistenceModule } from './og-persistence.module.js';
import { UploadModule } from '../uploads/upload.module.js';
import { MenuOgService } from './menu-og.service.js';
import { OgRenderer } from './og-renderer.js';
import { OgController } from './og.controller.js';

@Module({
  imports: [DatabaseModule, HanbiModule, MenuPersistenceModule, OgPersistenceModule, UploadModule],
  providers: [MenuOgService, OgRenderer],
  controllers: [OgController],
})
export class OgModule {
}
