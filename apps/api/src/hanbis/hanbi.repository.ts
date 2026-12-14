import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { hanbis } from '../database/schema.js';
import type { CreateHanbiDto, PatchHanbiDto } from './hanbi.dto.js';

@Injectable()
export class HanbiRepository {
  constructor(private readonly drizzleDbProvider: DrizzleDbProvider) {
  }

  async findById(id: bigint, lock = false) {
    const query = this.drizzleDbProvider.db.select().from(hanbis).where(eq(hanbis.id, id));
    const rows = await (lock ? query.for('update') : query);
    return rows[0];
  }

  list() {
    return this.drizzleDbProvider.db.select().from(hanbis).orderBy(hanbis.name, hanbis.id);
  }

  async create(input: CreateHanbiDto) {
    const { businessDays, ...fields } = input;
    const [row] = await this.drizzleDbProvider.db.insert(hanbis).values({ ...fields, businessDaysKnown: businessDays !== null }).returning();
    return row;
  }

  async update(id: bigint, input: PatchHanbiDto) {
    const { businessDays, ...fields } = input;
    const [row] = await this.drizzleDbProvider.db.update(hanbis).set({ ...fields, ...(businessDays === undefined ? {} : { businessDaysKnown: businessDays !== null }), updatedAt: new Date() }).where(eq(hanbis.id, id)).returning();
    return row;
  }
}
