import { Body, Controller, Get, Patch, Post, Param, UseGuards } from '@nestjs/common';
import { idSchema, validate } from '../common/validation.js';
import { AdminApiKeyGuard } from '../admin/admin-api-key.guard.js';
import { hanbiSchema, patchHanbiSchema } from './hanbi.dto.js';
import { HanbiService } from './hanbi.service.js';

@Controller('api/admin/hanbis')
@UseGuards(AdminApiKeyGuard)
export class HanbiAdminController
{
  constructor(private readonly hanbis: HanbiService)
  {
  }

  @Get()
  list()
  {
    return this.hanbis.list();
  }

  @Post()
  create(@Body() body: unknown)
  {
    return this.hanbis.create(validate(hanbiSchema, body));
  }

  @Patch(':id')
  patch(@Param('id') id: string, @Body() body: unknown)
  {
    return this.hanbis.update(BigInt(validate(idSchema, id)), validate(patchHanbiSchema, body));
  }
}
