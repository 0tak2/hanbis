import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { hanbiProjection } from '../database/read-projections.js';
import { hanbis } from '../database/schema.js';

@Injectable()
export class HanbiReadJoinRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async findById(id: bigint) {
    const [row] = await this.drizzleDbProvider.db.select(hanbiProjection).from(hanbis).where(eq(hanbis.id, id));
    return row;
  }

  list() {
    return this.drizzleDbProvider.db.select(hanbiProjection).from(hanbis).orderBy(hanbis.name, hanbis.id);
  }
}

export type HanbiReadRow = NonNullable<Awaited<ReturnType<HanbiReadJoinRepository['findById']>>>;
