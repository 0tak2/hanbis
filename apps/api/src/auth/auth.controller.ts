import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { UserOriginGuard } from './user-origin.guard.js';
import type { AuthenticatedRequest } from './auth-request.js';
import { validate } from '../common/validation.js';
import {
  emailCodeVerificationSchema,
  emailRequestSchema,
  loginCredentialsSchema,
  passwordResetCompletionSchema,
  refreshTokensSchema,
  signupCompletionSchema,
} from './auth.dto.js';

@Controller('api/v1/auth')
@UseGuards(UserOriginGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {
  }

  @Post('signup/send-email-verification')
  @HttpCode(HttpStatus.OK)
  requestSignup(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailRequestSchema, body);
    return this.authService.requestCode(input.email, 'signup', request.ip ?? 'unknown');
  }

  @Post('signup/verify-email-code')
  @HttpCode(HttpStatus.OK)
  verifySignup(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailCodeVerificationSchema, body);
    return this.authService.verifyCode(input.email, input.code, 'signup', request.ip ?? 'unknown');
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

  @Post('password-reset/send-email-verification')
  @HttpCode(HttpStatus.OK)
  requestPasswordReset(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailRequestSchema, body);
    return this.authService.requestCode(input.email, 'password-reset', request.ip ?? 'unknown');
  }

  @Post('password-reset/verify-email-code')
  @HttpCode(HttpStatus.OK)
  verifyPasswordReset(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailCodeVerificationSchema, body);
    return this.authService.verifyCode(input.email, input.code, 'password-reset', request.ip ?? 'unknown');
  }

  @Post('password-reset/complete')
  @HttpCode(HttpStatus.NO_CONTENT)
  completePasswordReset(@Body() body: unknown) {
    return this.authService.completePasswordReset(validate(passwordResetCompletionSchema, body));
  }

  @Post('recovery/send-email-verification')
  @HttpCode(HttpStatus.OK)
  requestRecovery(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailRequestSchema, body);
    return this.authService.requestCode(input.email, 'recovery', request.ip ?? 'unknown');
  }

  @Post('recovery/verify-email-code')
  @HttpCode(HttpStatus.OK)
  verifyRecovery(@Body() body: unknown, @Req() request: Request) {
    const input = validate(emailCodeVerificationSchema, body);
    return this.authService.verifyCode(input.email, input.code, 'recovery', request.ip ?? 'unknown');
  }

  @Post('recovery/complete')
  @HttpCode(HttpStatus.OK)
  completeRecovery(@Body() body: unknown) {
    return this.authService.completeRecovery(validate(passwordResetCompletionSchema, body));
  }
}
