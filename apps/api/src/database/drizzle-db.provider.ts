import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';

export function createDatabase(pool: Pool)
{
  return drizzle(pool);
}
export type DrizzleDatabase = ReturnType<typeof createDatabase>;
export type DrizzleTransaction = Parameters<Parameters<DrizzleDatabase['transaction']>[0]>[0];
type TransactionContext = { transaction: DrizzleTransaction; rollbackOnly: boolean; active: boolean };

export class TransactionRollbackOnlyError extends Error
{
  constructor()
  {
    super('내부 트랜잭션 실패로 전체 작업을 롤백합니다.');
  }
}

@Injectable()
export class DrizzleDbProvider implements OnModuleDestroy
{
  private readonly context = new AsyncLocalStorage<TransactionContext>();

  private readonly pool: Pool;

  private readonly database: DrizzleDatabase;

  constructor(config: ConfigService<Configuration, true>)
  {
    this.pool = new Pool({ connectionString: config.get('DATABASE_URL', { infer: true }), max: 10, connectionTimeoutMillis: 3000, query_timeout: 5000 });
    this.database = createDatabase(this.pool);
  }

  get db(): DrizzleDatabase | DrizzleTransaction
  {
    const current = this.context.getStore();
    if (current && !current.active)
    {
      throw new Error('종료된 트랜잭션을 사용할 수 없습니다. 비동기 작업을 await하세요.');
    }
    return current?.transaction ?? this.database;
  }

  async withTransaction<T>(action: () => Promise<T>): Promise<T>
  {
    const current = this.context.getStore();
    if (current)
    {
      if (!current.active)
      {
        throw new Error('종료된 트랜잭션입니다.');
      }
      try
      {
        return await action();
      }
      catch (error)
      {
        current.rollbackOnly = true;
        throw error;
      }
    }
    return this.database.transaction(async (transaction) =>
    {
      const context: TransactionContext = { transaction, rollbackOnly: false, active: true };
      return this.context.run(context, async () =>
      {
        try
        {
          const result = await action();
          if (context.rollbackOnly)
          {
            throw new TransactionRollbackOnlyError();
          }
          return result;
        }
        finally
        {
          context.active = false;
        }
      });
    });
  }

  async ping(): Promise<void>
  {
    await this.pool.query('SELECT 1');
  }

  async onModuleDestroy()
  {
    await this.pool.end();
  }
}
