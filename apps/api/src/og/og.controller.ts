import { Controller, Get, Param, Query } from '@nestjs/common';
import { dateSchema, idSchema, validate } from '../common/validation.js';
import { MenuOgService } from './menu-og.service.js';

@Controller('api/hanbis/:id/menus/og')
export class OgController
{
  constructor(private readonly og: MenuOgService)
  {
  }

  @Get()
  get(@Param('id') id: string, @Query('date') date: string)
  {
    return this.og.get(BigInt(validate(idSchema, id)), validate(dateSchema, date));
  }
}
