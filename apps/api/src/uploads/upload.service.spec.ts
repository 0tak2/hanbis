import { vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { configurationSchema } from '../config.js';
import { R2Storage } from './r2-storage.js';
import { UploadService } from './upload.service.js';

describe('사진 업로드 URL 발급', () =>
{
  it('네트워크 요청 없이 R2 PUT과 고정 CDN URL을 발급한다', async () =>
  {
    const result = await new UploadService(new R2Storage(new ConfigService(configurationSchema.parse(process.env)))).presign({ contentType: 'image/jpeg', size: 1234 });
    const upload = new URL(result.uploadUrl);
    expect(upload.hostname).toBe('test-account.r2.cloudflarestorage.com');
    expect(upload.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(upload.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(upload.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect([...upload.searchParams.keys()].some((key) => key.includes('checksum'))).toBe(false);
    expect(result.cdnUrl).toMatch(/^https:\/\/cdn\.example\.com\/food-photos\/[a-f0-9]+\.jpg$/);
    expect(result.headers).toEqual({ 'Content-Type': 'image/jpeg' });
    expect(upload.pathname.endsWith(new URL(result.cdnUrl).pathname)).toBe(true);
    expect(Date.parse(result.expiresAt)).toBeGreaterThan(Date.now());
  });
  it('스토리지 서명 실패를 503 오류로 변환한다', async () =>
  {
    const storage = new R2Storage(new ConfigService(configurationSchema.parse(process.env)));
    vi.spyOn(storage, 'presign').mockRejectedValueOnce(new Error('R2 장애'));
    await expect(new UploadService(storage).presign({ contentType: 'image/png', size: 100 })).rejects.toMatchObject({ status: 503 });
  });

});
