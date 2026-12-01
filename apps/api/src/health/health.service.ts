import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';

@Injectable()
export class HealthService
{
  constructor(private readonly database: DrizzleDbProvider)
  {
  }

  async check()
  {
    try
    {
      await this.database.ping();
      return { status: 'ok', database: true };
    }
    catch
    {
      throw new ServiceUnavailableException({ status: 'degraded', database: false });
    }
  }
}
