import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { users, type UserRow } from '../database/schema.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';

export interface CreateUserInput {
  email: string;
  nickname: string;
  passwordHash: string;
}

export interface RehashPasswordInput {
  id: bigint;
  expectedSecurityStamp: number;
  expectedPasswordHash: string;
  newPasswordHash: string;
}

export interface ClaimUnverifiedInput {
  id: bigint;
  expectedSecurityStamp: number;
  nickname: string;
  newPasswordHash: string;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async findByEmail(email: string, forUpdate = false): Promise<UserRow | undefined> {
    const query = this.drizzleDbProvider.db.select().from(users).where(eq(users.email, email)).limit(1);
    const rows = forUpdate ? await query.for('update') : await query;
    return rows[0];
  }

  async findById(id: bigint, forUpdate = false): Promise<UserRow | undefined> {
    const query = this.drizzleDbProvider.db.select().from(users).where(eq(users.id, id)).limit(1);
    const rows = forUpdate ? await query.for('update') : await query;
    return rows[0];
  }

  async create(input: CreateUserInput): Promise<UserRow> {
    const [row] = await this.drizzleDbProvider.db.insert(users).values(input).returning();
    return row;
  }

  async rehashPasswordIfUnchanged(input: RehashPasswordInput): Promise<UserRow | undefined> {
    const [row] = await this.drizzleDbProvider.db.update(users).set({
      passwordHash: input.newPasswordHash,
      updatedAt: new Date(),
    }).where(and(
      eq(users.id, input.id),
      eq(users.securityStamp, input.expectedSecurityStamp),
      eq(users.passwordHash, input.expectedPasswordHash),
      isNull(users.withdrawnAt),
    )).returning();
    return row;
  }

  async claimUnverified(input: ClaimUnverifiedInput): Promise<UserRow | undefined> {
    const [row] = await this.provider.db.update(users).set({
      nickname: input.nickname,
      passwordHash: input.newPasswordHash,
      emailVerifiedAt: new Date(),
      securityStamp: sql`${users.securityStamp} + 1`,
      updatedAt: new Date(),
    }).where(and(
      eq(users.id, input.id),
      eq(users.securityStamp, input.expectedSecurityStamp),
      isNull(users.emailVerifiedAt),
      isNull(users.withdrawnAt),
    )).returning();
    return row;
  }
}
