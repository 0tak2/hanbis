import { Injectable } from '@nestjs/common';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';

@Injectable()
export class R2Storage
{
  private readonly client: S3Client;

  constructor(private readonly config: ConfigService<Configuration, true>)
  {
    this.client = new S3Client({
      region: 'auto', endpoint: `https://${this.config.get('R2_ACCOUNT_ID', { infer: true })}.r2.cloudflarestorage.com`,
      forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
      credentials: { accessKeyId: this.config.get('R2_ACCESS_KEY_ID', { infer: true }), secretAccessKey: this.config.get('R2_SECRET_ACCESS_KEY', { infer: true }) },
      maxAttempts: 2,
    });
  }

  url(key: string): string
  {
    return `${this.config.get('CDN_BASE_URL', { infer: true }).replace(/\/$/, '')}/${key}`;
  }

  async presign(key: string, contentType: string, size: number, expiresIn: number): Promise<string>
  {
    return getSignedUrl(this.client, new PutObjectCommand({
      Bucket: this.config.get('R2_BUCKET', { infer: true }), Key: key, ContentType: contentType, ContentLength: size,
    }), { expiresIn, signableHeaders: new Set(['content-type', 'content-length']) });
  }

  async putPng(key: string, bytes: Buffer): Promise<string>
  {
    await this.client.send(new PutObjectCommand({
      Bucket: this.config.get('R2_BUCKET', { infer: true }), Key: key, Body: bytes, ContentType: 'image/png',
      CacheControl: 'public, max-age=31536000, immutable',
    }), { abortSignal: AbortSignal.timeout(10_000) });
    return this.url(key);
  }
}
