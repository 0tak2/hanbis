import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { settings } from './config';
import { Database } from './db';
import { ImageStorage } from './storage';
import { errorMessage } from './scrape.service';
import { MealDates } from './meal-dates';

export const ocrResultSchema = z.object({
  text: z.string(),
  model: z.string().min(1),
  lines: z.array(z.object({
    text: z.string(), confidence: z.number().min(0).max(1),
    polygon: z.array(z.array(z.number()).length(2)),
  })),
});

@Injectable()
export class OcrService {
  private busy = false;
  private readonly logger = new Logger(OcrService.name);
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ImageStorage) private readonly storage: ImageStorage,
    @Inject(MealDates) private readonly mealDates: MealDates,
  ) {}

  async drain() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.db.withLock('hanbis:ocr-consumer', async () => {
        // No live consumer can hold PROCESSING while this lock is ours.
        await this.db.menuImage.updateMany({ where: { ocrStatus: 'PROCESSING' }, data: { ocrStatus: 'PENDING' } });
        const images = await this.db.menuImage.findMany({
          where: { ocrStatus: 'PENDING' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 10,
        });
        for (const image of images) {
          await this.db.menuImage.update({ where: { id: image.id }, data: { ocrStatus: 'PROCESSING', ocrError: null } });
          // A scrape can replace an image during inference: never attach an old result to new bytes.
          const where = { id: image.id, sha256: image.sha256, ocrStatus: 'PROCESSING' as const };
          try {
            const bytes = await this.storage.read(image.filePath);
            const body = new FormData();
            body.append('image', new Blob([new Uint8Array(bytes)], { type: image.mimeType }), image.filePath);
            const response = await fetch(`${settings.OCR_URL}/ocr`, {
              method: 'POST', body, signal: AbortSignal.timeout(settings.OCR_TIMEOUT_MS),
            });
            if (!response.ok) throw new Error(`OCR 워커 응답: HTTP ${response.status}`);
            const result = ocrResultSchema.parse(await response.json());
            await this.db.menuImage.updateMany({ where, data: {
              ocrStatus: 'SUCCEEDED', ocrText: result.text, ocrResult: result as Prisma.InputJsonValue, ocrError: null,
            } });
          } catch (error) {
            this.logger.error(`image=${image.id} ${errorMessage(error)}`);
            await this.db.menuImage.updateMany({ where, data: { ocrStatus: 'FAILED', ocrError: errorMessage(error) } });
          }
        }
        // Also resolves records migrated from the old publication-date policy using existing OCR.
        await this.mealDates.refreshPending();
      });
    } finally { this.busy = false; }
  }

  async retry(imageId?: string) {
    return this.db.withLock('hanbis:ocr-consumer', async () => {
      const where = { ...(imageId ? { id: imageId } : {}), ocrStatus: 'FAILED' as const };
      const images = await this.db.menuImage.findMany({ where, select: { postId: true } });
      const result = await this.db.menuImage.updateMany({ where, data: { ocrStatus: 'PENDING', ocrError: null } });
      for (const postId of new Set(images.map((image) => image.postId))) await this.mealDates.refresh(postId);
      return result;
    });
  }
}
