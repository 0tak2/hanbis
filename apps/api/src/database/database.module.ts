import { Module } from '@nestjs/common';
import { DrizzleDbProvider } from './drizzle-db.provider.js';

@Module({
  providers: [DrizzleDbProvider],
  exports: [DrizzleDbProvider],
})
export class DatabaseModule
{
}
