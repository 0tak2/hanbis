import { Controller, ForbiddenException, Get, Param, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import type { AuthenticatedRequest } from '../auth/auth-request.js';
import { idSchema, validate } from '../common/validation.js';
import { UsersService } from './users.service.js';

@Controller('api/v1/users/:id')
export class UsersController {
  constructor(private readonly usersService: UsersService) {
  }

  @Get()
  @UseGuards(AccessTokenGuard)
  getProfile(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const userId = BigInt(validate(idSchema, id));
    if (userId.toString() !== request.auth.userId) {
      throw new ForbiddenException('다른 사용자의 정보에는 접근할 수 없습니다.');
    }
    return this.usersService.getProfile(userId, request.auth.securityStamp);
  }
}
