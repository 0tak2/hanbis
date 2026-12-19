import { Controller, Delete, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { requireOwnUserId, type AuthenticatedRequest } from '../auth/auth-request.js';
import { UserOriginGuard } from '../auth/user-origin.guard.js';
import { idSchema, validate } from '../common/validation.js';
import { UserHanbiLikesService } from './user-hanbi-likes.service.js';
import { hanbiLikePageQuerySchema } from './user-hanbi-likes.dto.js';

@Controller('api/v1/users/:id/likes/hanbis')
export class UserHanbiLikesController {
  constructor(private readonly likesService: UserHanbiLikesService) {
  }

  @Get()
  @UseGuards(AccessTokenGuard)
  list(@Param('id') id: string, @Query() query: unknown, @Req() request: AuthenticatedRequest) {
    const userId = requireOwnUserId(id, request);
    const { cursor, limit } = validate(hanbiLikePageQuerySchema, query);
    return this.likesService.list({
      userId, securityStamp: request.auth.securityStamp, limit, cursor: cursor === undefined ? undefined : BigInt(cursor),
    });
  }

  @Post(':hanbiId')
  @UseGuards(UserOriginGuard, AccessTokenGuard)
  @HttpCode(204)
  async add(@Param('id') id: string, @Param('hanbiId') hanbiId: string, @Req() request: AuthenticatedRequest): Promise<void> {
    await this.likesService.add({
      userId: requireOwnUserId(id, request), hanbiId: BigInt(validate(idSchema, hanbiId)), securityStamp: request.auth.securityStamp,
    });
  }

  @Delete(':hanbiId')
  @UseGuards(UserOriginGuard, AccessTokenGuard)
  @HttpCode(204)
  async remove(@Param('id') id: string, @Param('hanbiId') hanbiId: string, @Req() request: AuthenticatedRequest): Promise<void> {
    await this.likesService.remove({
      userId: requireOwnUserId(id, request), hanbiId: BigInt(validate(idSchema, hanbiId)), securityStamp: request.auth.securityStamp,
    });
  }
}
