import { Controller, Get, Query } from '@nestjs/common';
import { dateSchema, validate } from '../common/validation.js';
import { koreaDate } from '../time.js';
import { MenuService } from './menu.service.js';

@Controller('api/v1/hanbis')
export class TodayMenuController {
  constructor(private readonly menuService: MenuService) {
  }

  @Get()
  today(@Query('date') date?: string) {
    return this.menuService.today(validate(dateSchema, date ?? koreaDate()));
  }
}
