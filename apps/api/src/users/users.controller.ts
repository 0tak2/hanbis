import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import type { AuthenticatedRequest } from '../auth/auth-request.js';
import { UsersService } from './users.service.js';

@Controller('api/users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {
  }

  @Get()
  @UseGuards(AccessTokenGuard)
  getProfile(@Req() request: AuthenticatedRequest) {
    return this.users.getProfile(BigInt(request.auth.userId), request.auth.securityStamp);
  }
}
