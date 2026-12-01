import { randomBytes } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { R2Storage } from './r2-storage.js';
import type { PresignedUploadDto, PresignInputDto } from './upload.dto.js';

@Injectable()
export class UploadService
{
  constructor(private readonly storage: R2Storage)
  {
  }

  async presign(input: PresignInputDto): Promise<PresignedUploadDto>
  {
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[input.contentType];
    const key = `food-photos/${randomBytes(24).toString('hex')}.${extension}`;
    const expiresIn = 600;
    try
    {
      return { uploadUrl: await this.storage.presign(key, input.contentType, input.size, expiresIn),
        cdnUrl: this.storage.url(key), headers: { 'Content-Type': input.contentType },
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() };
    }
    catch
    {
      throw new ServiceUnavailableException('사진 업로드 URL을 발급하지 못했습니다.');
    }
  }
}
