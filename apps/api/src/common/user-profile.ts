import type { UserProfile } from '@hanbis/contracts/user';
import type { UserRow } from '../database/schema.js';

export function serializeUser(row: UserRow): UserProfile {
  return {
    id: row.id.toString(),
    email: row.email,
    nickname: row.nickname,
    emailVerifiedAt: row.emailVerifiedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
