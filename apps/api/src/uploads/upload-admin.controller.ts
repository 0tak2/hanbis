import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { validate } from '../common/validation.js';
import { AdminApiKeyGuard } from '../auth/admin-api-key.guard.js';
import { presignSchema } from './upload.dto.js';
import { UploadService } from './upload.service.js';

@Controller('api/v1/admin/uploads')
@UseGuards(AdminApiKeyGuard)
export class UploadAdminController {
  constructor(private readonly uploadService: UploadService) {
  }

  @Post('presign')
  @HttpCode(200)
  presign(@Body() body: unknown) {
    return this.uploadService.presign(validate(presignSchema, body));
  }
}
