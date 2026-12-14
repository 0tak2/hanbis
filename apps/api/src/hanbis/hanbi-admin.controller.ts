import { Body, Controller, Get, Patch, Post, Param, UseGuards } from '@nestjs/common';
import { idSchema, validate } from '../common/validation.js';
import { AdminApiKeyGuard } from '../auth/admin-api-key.guard.js';
import { hanbiSchema, patchHanbiSchema } from './hanbi.dto.js';
import { HanbiService } from './hanbi.service.js';

@Controller('api/v1/admin/hanbis')
@UseGuards(AdminApiKeyGuard)
export class HanbiAdminController {
  constructor(private readonly hanbiService: HanbiService) {
  }

  @Get()
  list() {
    return this.hanbiService.list();
  }

  @Post()
  create(@Body() body: unknown) {
    return this.hanbiService.create(validate(hanbiSchema, body));
  }

  @Patch(':id')
  patch(@Param('id') id: string, @Body() body: unknown) {
    return this.hanbiService.update(BigInt(validate(idSchema, id)), validate(patchHanbiSchema, body));
  }
}
