import '../env.js';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { hanbis } from './schema.js';

async function main()
{
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try
  {
    await drizzle(pool).insert(hanbis).values([
      { id: 1n, name: '밥플러스 서울숲점' },
      { id: 2n, name: '그린한식뷔페' },
    ]).onConflictDoNothing();
    await pool.query("SELECT setval(pg_get_serial_sequence('hanbis', 'id'), GREATEST((SELECT max(id) FROM hanbis), (SELECT last_value FROM hanbis_id_seq)))");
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
