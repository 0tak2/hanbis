import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { dateSchema, validate } from '../common/validation.js';
import { koreaDate } from '../time.js';
import { MenuService } from './menu.service.js';
import { OptionalAccessTokenGuard } from '../auth/optional-access-token.guard.js';
import type { OptionallyAuthenticatedRequest } from '../auth/auth-request.js';

@Controller('api/v1/hanbis')
export class TodayMenuController {
  constructor(private readonly menuService: MenuService) {
  }

  @Get()
  @UseGuards(OptionalAccessTokenGuard)
  today(@Req() request: OptionallyAuthenticatedRequest, @Query('date') date?: string) {
    return this.menuService.today(validate(dateSchema, date ?? koreaDate()), request.auth ? BigInt(request.auth.userId) : undefined);
  }
}
