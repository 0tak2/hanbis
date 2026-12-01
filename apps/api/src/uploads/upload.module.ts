import { Module } from '@nestjs/common';
import { R2Storage } from './r2-storage.js';
import { UploadService } from './upload.service.js';
import { UploadAdminController } from './upload-admin.controller.js';

@Module({
  providers: [R2Storage, UploadService],
  controllers: [UploadAdminController],
  exports: [R2Storage],
})
export class UploadModule
{
}
