import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { MenuOgImageRepository } from './menu-og-image.repository.js';

@Module({
  imports: [DatabaseModule],
  providers: [MenuOgImageRepository],
  exports: [MenuOgImageRepository],
})
export class OgPersistenceModule
{
}
