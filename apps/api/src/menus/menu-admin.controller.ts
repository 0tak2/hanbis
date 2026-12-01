import { Body, Controller, Delete, HttpCode, Param, Put, Query, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';
import { dateSchema, idSchema, validate } from '../common/validation.js';
import { AdminApiKeyGuard } from '../admin/admin-api-key.guard.js';
import { createMenuSchema } from './menu.dto.js';
import { MenuService } from './menu.service.js';

@Controller('api/admin/hanbis/:id/menus')
@UseGuards(AdminApiKeyGuard)
export class MenuAdminController
{
  constructor(private readonly menus: MenuService, private readonly config: ConfigService<Configuration, true>)
  {
  }

  @Put()
  put(@Param('id') id: string, @Query('date') date: string, @Body() body: unknown)
  {
    return this.menus.put(BigInt(validate(idSchema, id)), validate(dateSchema, date),
      validate(createMenuSchema(this.config.get('CDN_BASE_URL', { infer: true })), body));
  }

  @Delete()
  @HttpCode(204)
  delete(@Param('id') id: string, @Query('date') date: string)
  {
    return this.menus.delete(BigInt(validate(idSchema, id)), validate(dateSchema, date));
  }
}
