import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { validate } from '../common/validation.js';
import { AccessTokenGuard } from './access-token.guard.js';
import type { AuthenticatedRequest } from './auth-request.js';
import { AuthService } from './auth.service.js';
import { loginCredentialsSchema, refreshTokensSchema, signupSchema } from './auth.dto.js';
import { UserOriginGuard } from './user-origin.guard.js';

@Controller('api/auth')
@UseGuards(UserOriginGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {
  }

  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  signup(@Body() body: unknown, @Req() request: Request) {
    return this.auth.signup(validate(signupSchema, body), request.ip ?? 'unknown');
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: unknown, @Req() request: Request) {
    const input = validate(loginCredentialsSchema, body);
    return this.auth.login(input.email, input.password, request.ip ?? 'unknown');
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() body: unknown) {
    return this.auth.refresh(validate(refreshTokensSchema, body).refreshToken);
  }

  @Post('logout')
  @UseGuards(AccessTokenGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Req() request: AuthenticatedRequest) {
    return this.auth.logout(request.auth.sessionId);
  }
}
