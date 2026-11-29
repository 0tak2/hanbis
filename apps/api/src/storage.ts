import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { settings } from './config';

const MAX_BYTES = 20 * 1024 * 1024;

export function imageFormat(bytes: Buffer): { mimeType: string; extension: string } {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mimeType: 'image/png', extension: 'png' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mimeType: 'image/jpeg', extension: 'jpg' };
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return { mimeType: 'image/webp', extension: 'webp' };
  if (/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) return { mimeType: 'image/gif', extension: 'gif' };
  throw new Error('지원하는 이미지 파일이 아닙니다.');
}

@Injectable()
export class ImageStorage {
  async download(url: string) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok || !response.body) throw new Error(`이미지 다운로드 실패: HTTP ${response.status}`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) throw new Error('이미지가 20 MiB를 초과합니다.');
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    const { mimeType, extension } = imageFormat(bytes);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const filePath = `${sha256}.${extension}`;
    await mkdir(settings.STORAGE_DIR, { recursive: true });
    const target = this.absolute(filePath);
    try { await access(target); }
    catch {
      const temporary = `${target}.${randomUUID()}.tmp`;
      try { await writeFile(temporary, bytes); await rename(temporary, target); }
      finally { await rm(temporary, { force: true }); }
    }
    return { sha256, filePath, mimeType };
  }

  absolute(filePath: string) {
    if (basename(filePath) !== filePath) throw new Error('잘못된 이미지 경로입니다.');
    return join(settings.STORAGE_DIR, filePath);
  }

  read(filePath: string) { return readFile(this.absolute(filePath)); }
}
