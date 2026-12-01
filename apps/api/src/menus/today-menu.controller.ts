import { Controller, Get, Query } from '@nestjs/common';
import { dateSchema, validate } from '../common/validation.js';
import { koreaDate } from '../time.js';
import { MenuService } from './menu.service.js';

@Controller('api/hanbis')
export class TodayMenuController
{
  constructor(private readonly menus: MenuService)
  {
  }

  @Get()
  today(@Query('date') date?: string)
  {
    return this.menus.today(validate(dateSchema, date ?? koreaDate()));
  }
}
