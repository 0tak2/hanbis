import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import { Database } from './db';
import { OcrService } from './ocr.service';
import { ScrapeService, errorMessage } from './scrape.service';
import { cronIsDue, minuteSlot } from './time';

@Injectable()
export class Scheduler {
  private readonly logger = new Logger(Scheduler.name);
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ScrapeService) private readonly scraper: ScrapeService,
    @Inject(OcrService) private readonly ocr: OcrService,
  ) {}

  @Cron('* * * * *', { timeZone: 'Asia/Seoul', waitForCompletion: true })
  async tick(now = new Date()) {
    const slot = minuteSlot(now);
    const sources = await this.db.scrapeSource.findMany({
      where: { active: true, hanbi: { active: true } }, orderBy: { id: 'asc' },
    });
    for (const source of sources) {
      try {
        if (cronIsDue(source.cron, slot)) await this.scraper.run(source.id, 'SCHEDULED', slot);
      } catch (error) { this.logger.error(`source=${source.id} ${errorMessage(error)}`); }
    }
  }

  @Interval(5000)
  async processOcr() {
    try { await this.ocr.drain(); }
    catch (error) { this.logger.error(errorMessage(error)); }
  }
}
