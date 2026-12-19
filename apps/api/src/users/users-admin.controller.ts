import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { validate } from '../common/validation.js';
import { AdminApiKeyGuard } from '../auth/admin-api-key.guard.js';
import { adminUserPurgeSchema } from './user.dto.js';
import { UsersService } from './users.service.js';

@Controller('api/v1/admin/users')
@UseGuards(AdminApiKeyGuard)
export class UsersAdminController {
  constructor(private readonly usersService: UsersService) {
  }

  @Post('purge')
  @HttpCode(200)
  purge(@Body() body: unknown) {
    const input = validate(adminUserPurgeSchema, body);
    return this.usersService.purgeWithdrawn(new Date(input.withdrawnBefore), input.limit ?? 100,
      input.cursor === undefined ? undefined : BigInt(input.cursor));
  }
}
