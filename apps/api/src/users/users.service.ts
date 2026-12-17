import { Injectable, UnauthorizedException } from '@nestjs/common';
import { serializeUser } from '../common/user-profile.js';
import { UsersRepository } from './users.repository.js';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {
  }

  async getProfile(id: bigint, securityStamp: number) {
    const row = await this.usersRepository.findById(id);
    if (!row || row.withdrawnAt || row.securityStamp !== securityStamp) {
      throw new UnauthorizedException('로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요.');
    }
    return serializeUser(row);
  }
}
