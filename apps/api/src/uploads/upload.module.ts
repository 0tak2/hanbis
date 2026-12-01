import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { R2Storage } from './r2-storage.js';
import { UploadService } from './upload.service.js';
import { UploadAdminController } from './upload-admin.controller.js';

@Module({
  imports: [AuthModule],
  providers: [R2Storage, UploadService],
  controllers: [UploadAdminController],
  exports: [R2Storage],
})
export class UploadModule {
}
