import { vi } from 'vitest';
import { HealthService } from './health.service.js';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';

describe('상태 점검 서비스', () =>
{
  it('DB 장애를 503 오류로 변환한다', async () =>
  {
    const database = { ping: vi.fn<(...args: unknown[]) => Promise<unknown>>().mockRejectedValue(new Error('DB 장애')) };
    const service = new HealthService(database as unknown as DrizzleDbProvider);
    await expect(service.check()).rejects.toMatchObject({ status: 503 });
  });
});
