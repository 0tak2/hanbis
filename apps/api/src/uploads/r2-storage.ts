import { Injectable } from '@nestjs/common';
import { PutObjectCommand, S3Client, type PutObjectCommandInput } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';

export interface PutObjectOptions {
  key: string;
  body: NonNullable<PutObjectCommandInput['Body']>;
  contentType: string;
  cacheControl?: string;
}

@Injectable()
export class R2Storage {
  private readonly client: S3Client;

  constructor(private readonly configService: ConfigService<Configuration, true>) {
    this.client = new S3Client({
      region: 'auto', endpoint: `https://${this.configService.get('R2_ACCOUNT_ID', { infer: true })}.r2.cloudflarestorage.com`,
      forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
      credentials: { accessKeyId: this.configService.get('R2_ACCESS_KEY_ID', { infer: true }), secretAccessKey: this.configService.get('R2_SECRET_ACCESS_KEY', { infer: true }) },
      maxAttempts: 2,
    });
  }

  url(key: string): string {
    return `${this.configService.get('CDN_BASE_URL', { infer: true }).replace(/\/$/, '')}/${key}`;
  }

  async presign(key: string, contentType: string, size: number, expiresIn: number): Promise<string> {
    return getSignedUrl(this.client, new PutObjectCommand({
      Bucket: this.configService.get('R2_BUCKET', { infer: true }), Key: key, ContentType: contentType, ContentLength: size,
    }), { expiresIn, signableHeaders: new Set(['content-type', 'content-length']) });
  }

  async putObject({ key, body, contentType, cacheControl }: PutObjectOptions): Promise<string> {
    await this.client.send(new PutObjectCommand({
      Bucket: this.configService.get('R2_BUCKET', { infer: true }), Key: key, Body: body, ContentType: contentType,
      CacheControl: cacheControl,
    }), { abortSignal: AbortSignal.timeout(10_000) });
    return this.url(key);
  }
}
