import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { validate } from '../common/validation.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { requireOwnUserId, type AuthenticatedRequest } from '../auth/auth-request.js';
import { UserOriginGuard } from '../auth/user-origin.guard.js';
import { passwordChangeSchema, userProfileUpdateSchema, withdrawSchema } from './user.dto.js';
import { UsersService } from './users.service.js';

@Controller('api/v1/users/:id')
export class UsersController {
  constructor(private readonly usersService: UsersService) {
  }

  @Get()
  @UseGuards(AccessTokenGuard)
  getProfile(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.getProfile(requireOwnUserId(id, request), request.auth.securityStamp);
  }

  @Patch()
  @UseGuards(UserOriginGuard, AccessTokenGuard)
  updateProfile(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const userId = requireOwnUserId(id, request);
    const input = validate(userProfileUpdateSchema, body);
    return this.usersService.updateProfile(userId, request.auth.securityStamp, input.nickname);
  }

  @Post('password')
  @UseGuards(UserOriginGuard, AccessTokenGuard)
  @HttpCode(204)
  async changePassword(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Body() body: unknown): Promise<void> {
    const userId = requireOwnUserId(id, request);
    const input = validate(passwordChangeSchema, body);
    await this.usersService.changePassword(userId, request.auth.securityStamp, input.currentPassword, input.newPassword);
  }

  @Delete()
  @UseGuards(UserOriginGuard, AccessTokenGuard)
  @HttpCode(204)
  async withdraw(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Body() body: unknown): Promise<void> {
    const userId = requireOwnUserId(id, request);
    const input = validate(withdrawSchema, body);
    await this.usersService.withdraw(userId, request.auth.securityStamp, input.currentPassword);
  }
}
