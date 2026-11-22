import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma, RunTrigger } from '@prisma/client';
import { Database } from './db';
import { ScraperRegistry } from './scrapers/registry';
import { ImageStorage } from './storage';
import { scrapedPostSchema } from './scrapers/types';

export function errorMessage(error: unknown): string {
  return (error instanceof Error ? `${error.name}: ${error.message}` : '알 수 없는 오류').slice(0, 2000);
}

@Injectable()
export class ScrapeService {
  private readonly logger = new Logger(ScrapeService.name);
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ScraperRegistry) private readonly scrapers: ScraperRegistry,
    @Inject(ImageStorage) private readonly storage: ImageStorage,
  ) {}

  async run(sourceId: string, trigger: RunTrigger = 'MANUAL', scheduledFor?: Date) {
    return this.db.withLock(`hanbis:source:${sourceId}`, async () => {
      const source = await this.db.scrapeSource.findUniqueOrThrow({ where: { id: sourceId }, include: { hanbi: true } });
      if (!source.active || !source.hanbi.active) return;
      // Holding the source lock proves any earlier RUNNING record was interrupted.
      await this.db.scrapeRun.updateMany({ where: { sourceId, status: 'RUNNING' }, data: {
        status: 'FAILED', finishedAt: new Date(), error: '이전 프로세스가 수집 중 종료되었습니다.',
      } });
      let run;
      try {
        run = await this.db.scrapeRun.create({ data: { sourceId, trigger, scheduledFor } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && scheduledFor) return;
        throw error;
      }
      try {
        const scraped = await this.scrapers.scrape(source);
        if (!scraped || !scraped.images.length) {
          return await this.finish(run.id, 'UNCHANGED');
        }
        const post = scrapedPostSchema.parse(scraped);
        const stored = await this.db.menuPost.upsert({
          where: { sourceId_externalId: { sourceId, externalId: post.externalId } },
          update: {
            caption: post.caption, ...(post.publishedAt ? { publishedAt: post.publishedAt } : {}),
            expectedImageCount: post.images.length, mealDate: null, mealDateStatus: 'PENDING', mealDateBasis: null,
          },
          create: {
            sourceId, externalId: post.externalId, sourceUrl: post.sourceUrl,
            publishedAt: post.publishedAt, caption: post.caption, expectedImageCount: post.images.length,
          },
          include: { images: true },
        });
        let changed = false;
        const failures: string[] = [];
        for (const [position, url] of post.images.entries()) {
          try {
            const file = await this.storage.download(url);
            const previous = stored.images.find((image) => image.position === position);
            if (previous?.sha256 === file.sha256) continue;
            await this.db.menuImage.upsert({
              where: { postId_position: { postId: stored.id, position } },
              create: { postId: stored.id, position, sourceUrl: url, ...file },
              update: {
                sourceUrl: url, ...file, ocrStatus: 'PENDING', ocrText: null,
                ocrResult: Prisma.DbNull, ocrError: null,
              },
            });
            changed = true;
          } catch (error) { failures.push(`이미지 ${position + 1}: ${errorMessage(error)}`); }
        }
        if (failures.length) throw new Error(failures.join('\n'));
        if (stored.images.some((image) => image.position >= post.images.length)) {
          await this.db.menuImage.deleteMany({ where: { postId: stored.id, position: { gte: post.images.length } } });
          changed = true;
        }
        return await this.finish(run.id, changed ? 'SUCCEEDED' : 'UNCHANGED');
      } catch (error) {
        this.logger.error(`source=${sourceId} run=${run.id} ${errorMessage(error)}`);
        return this.db.scrapeRun.update({ where: { id: run.id }, data: {
          status: 'FAILED', error: errorMessage(error), finishedAt: new Date(),
        } });
      }
    });
  }

  private finish(id: string, status: 'SUCCEEDED' | 'UNCHANGED') {
    return this.db.scrapeRun.update({ where: { id }, data: { status, finishedAt: new Date() } });
  }
}
