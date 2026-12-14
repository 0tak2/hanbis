import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

@Injectable()
export class AuthPasswordService {
  normalize(password: string): string {
    return password.normalize('NFC');
  }

  hash(password: string): Promise<string> {
    return argon2.hash(this.normalize(password), {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 4,
    });
  }

  async verify(encoded: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(encoded, this.normalize(password));
    } catch {
      return false;
    }
  }

  needsRehash(encoded: string): boolean {
    return argon2.needsRehash(encoded, {
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 4,
    });
  }
}
