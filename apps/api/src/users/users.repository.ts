import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { users, type UserRow } from '../database/schema.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';

export interface CreateUserInput {
  email: string;
  nickname: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
}

export interface ReplacePasswordInput {
  id: bigint;
  expectedSecurityStamp: number;
  newPasswordHash: string;
}

export interface ChangePasswordInput extends ReplacePasswordInput {
  expectedPasswordHash: string;
}

export interface RehashPasswordInput extends ChangePasswordInput {
}

export interface WithdrawUserInput {
  id: bigint;
  expectedSecurityStamp: number;
  expectedPasswordHash: string;
}

export interface RestoreUserInput extends ReplacePasswordInput {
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

  async updateNickname(id: bigint, nickname: string): Promise<UserRow | undefined> {
    const [row] = await this.drizzleDbProvider.db.update(users).set({ nickname, updatedAt: new Date() })
      .where(and(eq(users.id, id), isNull(users.withdrawnAt))).returning();
    return row;
  }

  async replacePasswordAndIncrementSecurityStamp(input: ReplacePasswordInput): Promise<UserRow | undefined> {
    const [row] = await this.drizzleDbProvider.db.update(users).set({
      passwordHash: input.newPasswordHash,
      securityStamp: sql`${users.securityStamp} + 1`,
      updatedAt: new Date(),
    }).where(and(eq(users.id, input.id), eq(users.securityStamp, input.expectedSecurityStamp), isNull(users.withdrawnAt))).returning();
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

  async changePasswordAndIncrementSecurityStamp(input: ChangePasswordInput): Promise<UserRow | undefined> {
    const [row] = await this.drizzleDbProvider.db.update(users).set({
      passwordHash: input.newPasswordHash,
      securityStamp: sql`${users.securityStamp} + 1`,
      updatedAt: new Date(),
    }).where(and(
      eq(users.id, input.id),
      eq(users.securityStamp, input.expectedSecurityStamp),
      eq(users.passwordHash, input.expectedPasswordHash),
      isNull(users.withdrawnAt),
    )).returning();
    return row;
  }

  async withdrawAndIncrementSecurityStamp(input: WithdrawUserInput): Promise<UserRow | undefined> {
    const [row] = await this.drizzleDbProvider.db.update(users).set({
      withdrawnAt: new Date(),
      securityStamp: sql`${users.securityStamp} + 1`,
      updatedAt: new Date(),
    }).where(and(
      eq(users.id, input.id),
      eq(users.securityStamp, input.expectedSecurityStamp),
      eq(users.passwordHash, input.expectedPasswordHash),
      isNull(users.withdrawnAt),
    )).returning();
    return row;
  }

  async restoreAndIncrementSecurityStamp(input: RestoreUserInput): Promise<UserRow | undefined> {
    const [row] = await this.drizzleDbProvider.db.update(users).set({
      passwordHash: input.newPasswordHash,
      withdrawnAt: null,
      securityStamp: sql`${users.securityStamp} + 1`,
      updatedAt: new Date(),
    }).where(and(
      eq(users.id, input.id),
      eq(users.securityStamp, input.expectedSecurityStamp),
      isNotNull(users.withdrawnAt),
    )).returning();
    return row;
  }

  async lockPurgeCandidates(withdrawnBefore: Date, cursor: bigint | undefined, limit: number): Promise<UserRow[]> {
    const conditions = [lt(users.withdrawnAt, withdrawnBefore)];
    if (cursor !== undefined) {
      conditions.push(gt(users.id, cursor));
    }
    return this.drizzleDbProvider.db.select().from(users).where(and(...conditions)).orderBy(asc(users.id)).limit(limit).for('update');
  }

  async deleteByIds(ids: bigint[]): Promise<bigint[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.drizzleDbProvider.db.delete(users).where(inArray(users.id, ids)).returning({ id: users.id });
    return rows.map(({ id }) => id);
  }
}
