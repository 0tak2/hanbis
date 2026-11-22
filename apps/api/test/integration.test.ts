import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

vi.hoisted(() => {
  if (process.env.HANBIS_INTEGRATION === '1') {
    const url = process.env.HANBIS_TEST_DATABASE_URL;
    if (!url || !new URL(url).pathname.endsWith('_test')) {
      throw new Error('HANBIS_TEST_DATABASE_URL must point to a dedicated database ending in _test.');
    }
    process.env.DATABASE_URL = url;
  }
  process.env.OCR_URL = 'http://127.0.0.1:18080';
});

import { Database } from '../src/db';
import { settings } from '../src/config';
import { ImageStorage } from '../src/storage';
import { ScrapeService } from '../src/scrape.service';
import type { ScraperRegistry } from '../src/scrapers/registry';
import type { ScrapedPost } from '../src/scrapers/types';
import { OcrService } from '../src/ocr.service';
import { MenuQueries } from '../src/queries';
import { Scheduler } from '../src/scheduler';
import { HanbiController, SystemController } from '../src/controllers';
import { koreaDate } from '../src/time';
import { MealDates } from '../src/meal-dates';

const enabled = process.env.HANBIS_INTEGRATION === '1';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4XcAAAAASUVORK5CYII=', 'base64');

describe.skipIf(!enabled)('PostgreSQL pipeline and HTTP API', () => {
  let db: Database;
  let storage: ImageStorage;
  let service: ScrapeService;
  let ocr: OcrService;
  let queries: MenuQueries;
  let mealDates: MealDates;
  let app: INestApplication;
  let server: Server;
  let base: string;
  let sourceId: string;
  let hanbiId: string;
  let post: ScrapedPost;
  let workerFails = false;
  let ocrText = '제육볶음\n김치찌개';
  let onOcr: (() => Promise<void>) | undefined;
  const scrape = vi.fn();

  beforeAll(async () => {
    settings.STORAGE_DIR = await mkdtemp(join(tmpdir(), 'hanbis-test-'));
    db = new Database(); await db.onModuleInit();
    storage = new ImageStorage();
    service = new ScrapeService(db, { scrape } as unknown as ScraperRegistry, storage);
    mealDates = new MealDates(db);
    ocr = new OcrService(db, storage, mealDates);
    queries = new MenuQueries(db);
    server = createServer(async (req, res) => {
      if (req.url === '/ok.png') { res.setHeader('Content-Type', 'image/png'); res.end(png); }
      else if (req.url === '/ocr') {
        // Consume the multipart request before replying; this is a protocol fixture, not OCR inference.
        for await (const chunk of req) void chunk;
        if (onOcr) await onOcr();
        res.setHeader('Content-Type', 'application/json');
        res.statusCode = workerFails ? 500 : 200;
        res.end(JSON.stringify({ text: ocrText, model: 'fixture', lines: [] }));
      } else if (req.url === '/health') { res.setHeader('Content-Type', 'application/json'); res.end('{"status":"ok"}'); }
      else { res.statusCode = 500; res.end('download failure'); }
    });
    await new Promise<void>((resolve) => server.listen(18080, '127.0.0.1', resolve));
    class TestApp {}
    Module({ controllers: [HanbiController, SystemController], providers: [
      { provide: Database, useValue: db }, { provide: ImageStorage, useValue: storage },
      { provide: MenuQueries, useValue: queries },
    ] })(TestApp);
    app = await NestFactory.create(TestApp, { logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "Hanbi", "ScrapeSource", "ScrapeRun", "MenuPost", "MenuImage" CASCADE');
    const hanbi = await db.hanbi.create({ data: { name: '검증 한뷔' } });
    const source = await db.scrapeSource.create({ data: { hanbiId: hanbi.id, type: 'fixture', url: 'https://example.com' } });
    sourceId = source.id; hanbiId = hanbi.id;
    workerFails = false; onOcr = undefined; ocrText = '제육볶음\n김치찌개';
    post = { externalId: 'latest', sourceUrl: 'https://example.com/latest', publishedAt: new Date(), caption: `${koreaDate()} 오늘 식단`, images: ['http://127.0.0.1:18080/ok.png'] };
    scrape.mockReset(); scrape.mockImplementation(async () => post);
  });

  afterAll(async () => {
    if (app) await app.close();
    else if (db) await db.onModuleDestroy();
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (storage) await rm(settings.STORAGE_DIR, { recursive: true, force: true });
  });

  it('persists originals, avoids duplicate posts/OCR, and retains every manual run', async () => {
    expect((await service.run(sourceId))?.status).toBe('SUCCEEDED');
    await ocr.drain();
    expect((await service.run(sourceId))?.status).toBe('UNCHANGED');
    expect(await db.menuPost.count()).toBe(1);
    expect(await db.menuImage.count()).toBe(1);
    expect(await db.scrapeRun.count()).toBe(2);
    const image = await db.menuImage.findFirstOrThrow();
    expect(image.ocrStatus).toBe('SUCCEEDED');
    expect(image.ocrText).toContain('제육볶음');
    expect(await storage.read(image.filePath)).toEqual(png);
  });

  it('serializes each source and deduplicates scheduled slots in PostgreSQL', async () => {
    const slot = new Date('2026-11-22T01:00:00Z');
    await Promise.all([service.run(sourceId, 'SCHEDULED', slot), service.run(sourceId, 'SCHEDULED', slot)]);
    await service.run(sourceId, 'SCHEDULED', slot);
    expect(await db.scrapeRun.count()).toBe(1);
    expect(scrape).toHaveBeenCalledTimes(1);
  });

  it('keeps operator edits when the seed command is rerun', async () => {
    const seed = () => execFileSync(process.execPath,
      ['apps/api/node_modules/tsx/dist/cli.mjs', 'apps/api/prisma/seed.ts'], { env: process.env });
    seed();
    const seedHanbiId = '00000000-0000-4000-8000-000000000001';
    const seedSourceId = '10000000-0000-4000-8000-000000000001';
    await db.hanbi.update({ where: { id: seedHanbiId }, data: { name: '운영자가 변경한 이름' } });
    await db.scrapeSource.update({ where: { id: seedSourceId }, data: {
      cron: '0 11 * * *', active: false, url: 'https://pf.kakao.com/_different/posts',
    } });
    seed();
    expect(await db.scrapeSource.count()).toBe(3);
    expect((await db.hanbi.findUniqueOrThrow({ where: { id: seedHanbiId } })).name).toBe('운영자가 변경한 이름');
    expect(await db.scrapeSource.findUniqueOrThrow({ where: { id: seedSourceId } })).toMatchObject({
      cron: '0 11 * * *', active: false, url: 'https://pf.kakao.com/_different/posts',
    });
  });

  it('rereads DB sources and cron changes without restarting, isolates invalid sources', async () => {
    const scheduler = new Scheduler(db, service, ocr);
    const slot = new Date('2026-11-22T01:00:00Z');
    await scheduler.tick(slot);
    const added = await db.scrapeSource.create({ data: { hanbiId, type: 'fixture', url: 'https://example.com/added', cron: '1 10 * * *' } });
    await db.scrapeSource.create({ data: { hanbiId, type: 'fixture', url: 'https://example.com/bad', cron: 'invalid' } });
    await scheduler.tick(new Date('2026-11-22T01:01:00Z'));
    expect(await db.scrapeRun.count({ where: { sourceId: added.id } })).toBe(1);
    await db.scrapeSource.update({ where: { id: added.id }, data: { active: false, cron: '2 10 * * *' } });
    await scheduler.tick(new Date('2026-11-22T01:02:00Z'));
    expect(await db.scrapeRun.count()).toBe(2);
  });

  it('preserves good downloads when another image fails, recovers on the next scrape', async () => {
    post.images.push('http://127.0.0.1:18080/bad.png');
    expect((await service.run(sourceId))?.status).toBe('FAILED');
    expect(await db.menuImage.count()).toBe(1);
    await ocr.drain();
    expect((await queries.today()).hanbis[0].menus).toHaveLength(1);
    post.images[1] = 'http://127.0.0.1:18080/ok.png';
    expect((await service.run(sourceId))?.status).toBe('SUCCEEDED');
    expect(await db.menuImage.count()).toBe(2);
    expect((await db.menuImage.findFirstOrThrow({ where: { position: 0 } })).ocrStatus).toBe('SUCCEEDED');
  });

  it('does not fall back to old images when the latest post has no image', async () => {
    await service.run(sourceId);
    post = { ...post, externalId: 'new-video', images: [] };
    expect((await service.run(sourceId))?.status).toBe('UNCHANGED');
    expect(await db.menuPost.count()).toBe(1);
  });

  it('prefers content dates, falls back through metadata/scrape dates, and preserves conflict history', async () => {
    post.publishedAt = new Date('2026-11-20T06:56:00Z'); post.caption = null;
    ocrText = '11월 23일(월)\n등심돈까스';
    await service.run(sourceId);
    expect((await db.menuPost.findFirstOrThrow()).mealDateStatus).toBe('PENDING');
    await ocr.drain();
    const confirmed = await db.menuPost.findFirstOrThrow();
    expect(confirmed.mealDate?.toISOString().slice(0, 10)).toBe('2026-11-23');
    expect((await queries.today('2026-11-20')).hanbis[0].menus).toHaveLength(0);
    expect((await queries.today('2026-11-23')).hanbis[0].menus).toHaveLength(1);
    post = { ...post, externalId: 'missing-date' }; ocrText = '제육볶음';
    await service.run(sourceId); await ocr.drain();
    expect(await db.menuPost.findFirstOrThrow({ where: { externalId: 'missing-date' } })).toMatchObject({
      mealDateBasis: 'SOURCE_METADATA', mealDate: new Date('2026-11-20T00:00:00Z'),
    });
    post = { ...post, externalId: 'scrape-date', publishedAt: null };
    await service.run(sourceId); await ocr.drain();
    const fallback = await db.menuPost.findFirstOrThrow({ where: { externalId: 'scrape-date' } });
    expect(fallback.mealDateBasis).toBe('SCRAPED_AT');
    expect(fallback.mealDate?.toISOString().slice(0, 10)).toBe(koreaDate(fallback.createdAt));
    post = { ...post, externalId: 'conflict', caption: '11/23 식단' }; ocrText = '11월 24일';
    await service.run(sourceId); await ocr.drain();
    expect((await db.menuPost.findFirstOrThrow({ where: { externalId: 'conflict' } })).mealDateStatus).toBe('CONFLICT');
    expect((await queries.today('2026-11-24')).hanbis[0].menus).toHaveLength(0);
    const history = [];
    let cursor: string | undefined;
    do {
      const page = await queries.history(hanbiId, cursor, '1');
      history.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(history).toHaveLength(4);
    expect(new Set(history.map((item) => item.id)).size).toBe(4);
    expect(history.at(-1)?.mealDate).toBeNull();
  });

  it('records OCR failures, retries explicitly and resumes interrupted work', async () => {
    await service.run(sourceId);
    workerFails = true; await ocr.drain();
    let image = await db.menuImage.findFirstOrThrow();
    expect(image.ocrStatus).toBe('FAILED');
    expect(await storage.read(image.filePath)).toEqual(png);
    expect((await ocr.retry(image.id))?.count).toBe(1);
    workerFails = false; await ocr.drain();
    image = await db.menuImage.findFirstOrThrow();
    expect(image.ocrStatus).toBe('SUCCEEDED');
    await db.menuImage.update({ where: { id: image.id }, data: { ocrStatus: 'PROCESSING' } });
    await new OcrService(db, storage, mealDates).drain();
    expect((await db.menuImage.findFirstOrThrow()).ocrStatus).toBe('SUCCEEDED');
  });

  it('does not write an old OCR result onto an image replaced during inference', async () => {
    await service.run(sourceId);
    const image = await db.menuImage.findFirstOrThrow();
    onOcr = async () => {
      await db.menuImage.update({ where: { id: image.id }, data: { sha256: 'changed', ocrStatus: 'PENDING' } });
    };
    await ocr.drain();
    const replaced = await db.menuImage.findFirstOrThrow();
    expect(replaced.ocrStatus).toBe('PENDING');
    expect(replaced.ocrText).toBeNull();
  });

  it('returns today only, paginates stable history, serves originals and rejects malformed requests', async () => {
    const empty = await db.hanbi.create({ data: { name: '식단 없는 한뷔' } });
    post.publishedAt = new Date('2026-11-20T00:00:00Z');
    post.caption = '11월 20일 식단';
    await service.run(sourceId);
    post = { ...post, externalId: 'today', publishedAt: new Date(), caption: `${koreaDate()} 오늘 식단` };
    await service.run(sourceId); await ocr.drain();
    const response = await fetch(`${base}/api/hanbis`);
    expect(response.status).toBe(200);
    const today = await response.json();
    expect(today.date).toBe(koreaDate());
    expect(today.hanbis.find((h: { id: string }) => h.id === empty.id).menus).toEqual([]);
    expect(today.hanbis.find((h: { id: string }) => h.id === hanbiId).menus).toHaveLength(1);
    const first = await queries.history(hanbiId, undefined, '1');
    const next = await queries.history(hanbiId, first.nextCursor!, '1');
    expect(first.items[0].mealDate! > next.items[0].mealDate!).toBe(true);
    expect(next.nextCursor).toBeNull();
    const media = await fetch(`${base}${first.items[0].images[0].url}`);
    expect(media.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await media.arrayBuffer())).toEqual(png);
    expect((await fetch(`${base}/api/hanbis?date=2026-02-30`)).status).toBe(400);
    expect((await fetch(`${base}/api/hanbis/${hanbiId}/menus?cursor=garbage`)).status).toBe(400);
    expect((await fetch(`${base}/api/hanbis/${hanbiId}/menus?limit=51`)).status).toBe(400);
    expect((await fetch(`${base}/api/hanbis/${randomUUID()}`)).status).toBe(404);
    expect((await fetch(`${base}/api/hanbis`, { method: 'POST' })).status).toBe(404);
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });
});
