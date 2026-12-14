import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { dateSchema, decodeCursor, idSchema, validate } from '../common/validation.js';
import { MenuService } from './menu.service.js';

@Controller('api/v1/hanbis/:id/menus')
export class MenuController {
  constructor(private readonly menuService: MenuService) {
  }

  @Get()
  get(@Param('id') id: string, @Query('date') date?: string, @Query('cursor') cursor?: string, @Query('limit') limit?: string) {
    const hanbiId = BigInt(validate(idSchema, id));
    if (date !== undefined) {
      return this.menuService.get(hanbiId, validate(dateSchema, date));
    }
    return this.menuService.history(hanbiId, validate(z.coerce.number().int().min(1).max(50), limit ?? 20),
      cursor === undefined ? undefined : decodeCursor(cursor));
  }
}
