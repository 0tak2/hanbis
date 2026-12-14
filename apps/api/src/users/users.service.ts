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
      throw new UnauthorizedException('인증 정보가 만료되었습니다.');
    }
    return serializeUser(row);
  }
}
