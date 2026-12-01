import '../env.js';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

async function main()
{
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try
  {
    await migrate(drizzle(pool), { migrationsFolder: resolve(import.meta.dirname, '../../drizzle') });
  }
  finally
  {
    await pool.end();
  }
}
main().catch((error) =>
{
  console.error(error);
  process.exitCode = 1;
});
