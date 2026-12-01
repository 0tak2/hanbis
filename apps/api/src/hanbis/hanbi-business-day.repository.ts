import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { hanbiBusinessDays } from '../database/schema.js';

@Injectable()
export class HanbiBusinessDayRepository
{
  constructor(private readonly database: DrizzleDbProvider)
  {
  }

  async replace(id: bigint, values: number[])
  {
    await this.delete(id);
    if (values.length)
    {
      await this.database.db.insert(hanbiBusinessDays).values(values.map((value) => ({ hanbiId: id, day: value })));
    }
  }

  async delete(id: bigint)
  {
    await this.database.db.delete(hanbiBusinessDays).where(eq(hanbiBusinessDays.hanbiId, id));
  }
}
