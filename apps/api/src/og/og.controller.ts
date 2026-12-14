import { Controller, Get, Param, Query } from '@nestjs/common';
import { dateSchema, idSchema, validate } from '../common/validation.js';
import { MenuOgService } from './menu-og.service.js';

@Controller('api/v1/hanbis/:id/menus/og')
export class OgController {
  constructor(private readonly menuOgService: MenuOgService) {
  }

  @Get()
  get(@Param('id') id: string, @Query('date') date: string) {
    return this.menuOgService.get(BigInt(validate(idSchema, id)), validate(dateSchema, date));
  }
}
