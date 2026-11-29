import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { settings } from './config';

@Injectable()
export class Database extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  // Session advisory locks must use a dedicated connection, never Prisma's transaction pool.
  private readonly locks = new Pool({ connectionString: settings.DATABASE_URL, max: 8 });

  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.locks.end(); await this.$disconnect(); }

  async withLock<T>(key: string, action: () => Promise<T>): Promise<T | undefined> {
    const client = await this.locks.connect();
    try {
      const result = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked', [key],
      );
      if (!result.rows[0].locked) return undefined;
      try { return await action(); }
      finally { await client.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [key]); }
    } finally { client.release(); }
  }
}
