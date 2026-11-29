import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { HanbiController, SystemController } from './controllers';
import { Database } from './db';
import { OcrService } from './ocr.service';
import { MenuQueries } from './queries';
import { Scheduler } from './scheduler';
import { ScrapeService } from './scrape.service';
import { InstagramClient } from './scrapers/instagram';
import { ScraperRegistry } from './scrapers/registry';
import { ImageStorage } from './storage';
import { MealDates } from './meal-dates';

@Module({
  providers: [Database, ImageStorage, InstagramClient, ScraperRegistry, ScrapeService, OcrService, MenuQueries, MealDates],
  exports: [Database, InstagramClient, ScrapeService, OcrService],
  controllers: [HanbiController, SystemController],
})
export class CoreModule {}

@Module({ imports: [CoreModule, ScheduleModule.forRoot()], providers: [Scheduler] })
export class AppModule {}
