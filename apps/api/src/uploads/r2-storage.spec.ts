import { vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { configurationSchema } from '../config.js';
import { R2Storage } from './r2-storage.js';

describe('R2 객체 업로드', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('바이너리 본문과 MIME 타입을 전달하고 캐시 정책은 호출자가 선택한다', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation(async () => ({ $metadata: {} }));
    const storage = new R2Storage(new ConfigService(configurationSchema.parse(process.env)));
    const body = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

    const url = await storage.putObject({ key: 'documents/menu.pdf', body, contentType: 'application/pdf' });

    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command.input).toMatchObject({
      Bucket: 'test-bucket', Key: 'documents/menu.pdf', Body: body, ContentType: 'application/pdf',
    });
    expect(command.input.CacheControl).toBeUndefined();
    expect(url).toBe('https://cdn.example.com/documents/menu.pdf');
  });

  it('문자열 본문과 지정한 캐시 정책으로 업로드한다', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation(async () => ({ $metadata: {} }));
    const storage = new R2Storage(new ConfigService(configurationSchema.parse(process.env)));
    const body = JSON.stringify({ items: ['밥'] });

    await storage.putObject({
      key: 'exports/menu.json', body, contentType: 'application/json', cacheControl: 'no-store',
    });

    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command.input).toMatchObject({
      Body: body, ContentType: 'application/json', CacheControl: 'no-store',
    });
  });
});
