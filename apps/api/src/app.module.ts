import { Module } from '@nestjs/common';
import { ConfigurationModule } from './configuration.module.js';
import { HanbiModule } from './hanbis/hanbi.module.js';
import { MenuModule } from './menus/menu.module.js';
import { OgModule } from './og/og.module.js';
import { UploadModule } from './uploads/upload.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [ConfigurationModule, HanbiModule, MenuModule, OgModule, UploadModule, HealthModule],
})
export class AppModule {
}
