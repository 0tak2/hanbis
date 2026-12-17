import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { validate } from '../common/validation.js';
import { AccessTokenGuard } from './access-token.guard.js';
import type { AuthenticatedRequest } from './auth-request.js';
import { AuthService } from './auth.service.js';
import { emailCodeVerificationSchema, emailRequestSchema, loginCredentialsSchema, refreshTokensSchema, signupCompletionSchema } from './auth.dto.js';
import { UserOriginGuard } from './user-origin.guard.js';

@Controller('api/v1/auth')
@UseGuards(UserOriginGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {
  }

  @Post('signup/send-email-verification')
  @HttpCode(HttpStatus.OK)
  requestSignup(@Body() body: unknown, @Req() request: Request) {
    return this.authService.requestSignupCode(validate(emailRequestSchema, body).email, request.ip ?? 'unknown');
  }

  @Post('signup/verify-email-code')
  @HttpCode(HttpStatus.OK)
  verifySignup(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailCodeVerificationSchema, body);
    return this.authService.verifySignupCode(input.email, input.code, request.ip ?? 'unknown');
  }

  @Post('signup/complete')
  @HttpCode(HttpStatus.CREATED)
  completeSignup(@Body() body: unknown) {
    return this.authService.completeSignup(validate(signupCompletionSchema, body));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: unknown, @Req() request: Request) {
    const input = validate(loginCredentialsSchema, body);
    return this.authService.login(input.email, input.password, request.ip ?? 'unknown');
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() body: unknown) {
    return this.authService.refresh(validate(refreshTokensSchema, body).refreshToken);
  }

  @Post('logout')
  @UseGuards(AccessTokenGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Req() request: AuthenticatedRequest) {
    return this.authService.logout(request.auth.sessionId);
  }
}
