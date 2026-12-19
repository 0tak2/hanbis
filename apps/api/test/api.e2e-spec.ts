import { vi } from 'vitest';
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { configurationSchema } from '../src/config.js';
import { AuthEmailService } from '../src/auth/auth-email.service.js';
import { MenuReadJoinRepository } from '../src/menus/menu-read.join-repository.js';
import type { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { AppModule } from '../src/app.module.js';
import { DrizzleDbProvider, TransactionRollbackOnlyError } from '../src/database/drizzle-db.provider.js';
import { HanbiRepository } from '../src/hanbis/hanbi.repository.js';
import { DailyMenuRepository } from '../src/menus/daily-menu.repository.js';
import { hanbiSchema, type HanbiDto } from '../src/hanbis/hanbi.dto.js';
import { menuSchema, type DailyMenuDto, type MenuPageDto, type MenuOgDto } from '../src/menus/menu.dto.js';
import type { TodayResponseDto } from '../src/hanbis/hanbi.dto.js';
import type { PresignedUploadDto } from '../src/uploads/upload.dto.js';
import { R2Storage } from '../src/uploads/r2-storage.js';
import { MenuOgService } from '../src/og/menu-og.service.js';
import { MenuService } from '../src/menus/menu.service.js';

const key = 'test-admin-key-that-is-at-least-32-characters';
const date = '2026-11-29';
const input = { items: ['제육볶음', '김치찌개'], sourceUrl: 'https://example.com/post', photoUrls: [] };

describe('관리자 API·트랜잭션·OG HTTP e2e', () => {
  let container: StartedPostgreSqlContainer;
  let redisContainer: StartedRedisContainer;
  let read: MenuReadJoinRepository;
  let app: INestApplication;
  let pool: Pool;
  let base: string;
  let database: DrizzleDbProvider;
  let hanbis: HanbiRepository;
  let menus: DailyMenuRepository;
  let hanbi: HanbiDto;
  let storage: R2Storage;

  async function request<T = unknown>(path: string, method = 'GET', body?: unknown, admin = true) {
    const response = await fetch(`${base}${path}`, { method,
      headers: { ...(admin ? { 'x-admin-api-key': key } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: (response.status === 204 ? null : await response.json()) as T };
  }
  const menuPath = () => `/api/v1/admin/hanbis/${hanbi.id}/menus?date=${date}`;
  const emailSender = { sendCode: vi.fn(async () => undefined) };

  beforeAll(async () => {
    redisContainer = await new RedisContainer('redis:8.4-alpine').start();
    container = await new PostgreSqlContainer('postgres:17-alpine').withDatabase('hanbis_test').start();
    const value = container.getConnectionUri();
    pool = new Pool({ connectionString: value });
    await migrate(drizzle(pool), { migrationsFolder: resolve(import.meta.dirname, '../drizzle') });
    const testingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(configurationSchema.parse({ ...process.env, DATABASE_URL: value, REDIS_URL: redisContainer.getConnectionUrl() })))
      .overrideProvider(AuthEmailService)
      .useValue(emailSender)
      .compile();
    app = testingModule.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    database = app.get(DrizzleDbProvider);
    hanbis = app.get(HanbiRepository);
    menus = app.get(DailyMenuRepository);
    read = app.get(MenuReadJoinRepository);
    storage = app.get(R2Storage);
  });
  beforeEach(async () => {
    emailSender.sendCode.mockClear();
    await pool.query('TRUNCATE daily_menu_items, daily_menu_photos, menu_og_images, hanbi_business_days, daily_menus, hanbis RESTART IDENTITY');
    hanbi = (await request<HanbiDto>('/api/v1/admin/hanbis', 'POST', { name: '테스트 매장' })).body;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await container?.stop();
    await redisContainer?.stop();
  });

  it('모든 관계 ID는 bigint이며 DB 외래 키와 배열 컬럼이 없다', async () => {
    expect((await pool.query("SELECT * FROM pg_constraint WHERE contype = 'f' AND conrelid IN ('hanbis'::regclass, 'daily_menus'::regclass)")).rows).toEqual([]);
    const result = await pool.query("SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND column_name IN ('id', 'hanbi_id') AND table_name IN ('hanbis', 'daily_menus')");
    expect(result.rows).toHaveLength(3);
    expect(result.rows.every((row) => row.data_type === 'bigint')).toBe(true);
    expect((await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND data_type IN ('ARRAY', 'json', 'jsonb')")).rows).toEqual([]);
  });
  it('여러 레포지토리 변경을 커밋하고 콜백 결과를 반환한다', async () => {
    const result = await database.withTransaction(async () => {
      const parent = await hanbis.create(hanbiSchema.parse({ name: '트랜잭션 매장' }));
      const menu = await menus.upsert(parent.id, date, menuSchema.parse(input));
      return { parentId: parent.id, menuId: menu.id };
    });
    expect((await read.findByDate(result.parentId, date))?.id).toBe(result.menuId);
  });
  it('예외가 발생하면 여러 레포지토리 변경을 롤백한다', async () => {
    await expect(database.withTransaction(async () => {
      const parent = await hanbis.create(hanbiSchema.parse({ name: '롤백 매장' }));
      await menus.upsert(parent.id, date, menuSchema.parse(input));
      throw new Error('rollback');
    })).rejects.toThrow('rollback');
    expect(await hanbis.list()).toHaveLength(1);
    expect((await pool.query('SELECT * FROM daily_menus')).rows).toHaveLength(0);
  });
  it('중첩 트랜잭션에 합류하며 내부 오류를 잡아도 커밋을 거부한다', async () => {
    const outside = database.db;
    await expect(database.withTransaction(async () => {
      const transaction = database.db;
      await database.withTransaction(async () => {
        expect(database.db).toBe(transaction);
      });
      await hanbis.create(hanbiSchema.parse({ name: '중첩 매장' }));
      try {
        await database.withTransaction(async () => {
          throw new Error('inner');
        });
      } catch {
        // 내부 실패를 처리해도 트랜잭션 전체는 롤백해야 한다.
      }
      return 'must not commit';
    })).rejects.toBeInstanceOf(TransactionRollbackOnlyError);
    expect(await hanbis.list()).toHaveLength(1);
    expect(database.db).toBe(outside);
  });
  it('병렬 ALS 컨텍스트를 격리하고 외부 DB를 복원한다', async () => {
    const outside = database.db;
    const transactions = await Promise.all([1, 2].map((index) => database.withTransaction(async () => {
      const transaction = database.db;
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(database.db).toBe(transaction);
      await hanbis.create(hanbiSchema.parse({ name: `병렬 ${index}` }));
      return transaction;
    })));
    expect(transactions[0]).not.toBe(transactions[1]);
    expect(database.db).toBe(outside);
    expect(await hanbis.list()).toHaveLength(3);
  });
  it('모든 관리자 조회·변경에 관리자 인증을 요구한다', async () => {
    expect((await request('/api/v1/admin/hanbis', 'GET', undefined, false)).status).toBe(401);
    expect((await request('/api/v1/admin/hanbis', 'POST', { name: 'forbidden' }, false)).status).toBe(401);
    expect((await request(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', { name: '변경' }, false)).status).toBe(401);
    expect((await request(menuPath(), 'PUT', input, false)).status).toBe(401);
    expect((await request(menuPath(), 'DELETE', undefined, false)).status).toBe(401);
    expect((await request('/api/v1/admin/uploads/presign', 'POST', { contentType: 'image/png', size: 10 }, false)).status).toBe(401);
    expect((await fetch(`${base}/api/v1/admin/hanbis`, { headers: { 'x-admin-api-key': 'wrong-key' } })).status).toBe(401);
  });
  it('트랜잭션 종료 후 유출된 비동기 DB 접근을 거부한다', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let late!: Promise<unknown>;
    await database.withTransaction(async () => {
      late = (async () => {
        await gate;
        return database.db;
      })();
    });
    release();
    await expect(late).rejects.toThrow('종료된 트랜잭션');
  });
  it('DB 외래 키 없이 서비스에서 존재하지 않는 부모를 거부한다', async () => {
    expect((await request('/api/v1/admin/hanbis/999/menus?date=2026-11-29', 'PUT', input)).status).toBe(404);
    expect((await pool.query('SELECT * FROM daily_menus')).rows).toHaveLength(0);
  });
  it('사진 순서를 보존하고 R2 확인 없이 정규화하여 저장한다', async () => {
    const put = vi.spyOn(storage, 'putObject');
    const photos = ['https://cdn.example.com/food-photos/second.jpg', 'https://cdn.example.com/food-photos/first.jpg'];
    const response = await request<DailyMenuDto>(menuPath(), 'PUT', { ...input, photoUrls: photos });
    expect(response.status).toBe(200);
    expect(response.body.photoUrls).toEqual(photos);
    expect(response.body.ogImageUrl).toBeNull();
    expect(put).not.toHaveBeenCalled();
    expect((await request(`/api/v1/hanbis/${hanbi.id}/menus?date=${date}`)).body).toEqual(response.body);
    expect((await request('/api/v1/admin/uploads/1/complete', 'POST', {})).status).toBe(404);
  });
  it('동시 수정에도 식단 ID를 유지하고 자식 항목을 교체한다', async () => {
    const first = await request<DailyMenuDto>(menuPath(), 'PUT', input);
    await Promise.all([1, 2, 3].map((index) => request(menuPath(), 'PUT', { ...input, items: [`메뉴 ${index}`] })));
    const final = await request<DailyMenuDto>(`/api/v1/hanbis/${hanbi.id}/menus?date=${date}`);
    expect(final.body.id).toBe(first.body.id);
    expect((await pool.query('SELECT * FROM daily_menus')).rows).toHaveLength(1);
    expect((await pool.query('SELECT * FROM daily_menu_items')).rows).toHaveLength(1);
  });
  it('안전한 정수 범위를 넘는 ID를 문자열로 보존한다', async () => {
    await pool.query("INSERT INTO hanbis(id, name) VALUES (9007199254740993, '큰 ID')");
    const response = await request<HanbiDto>('/api/v1/hanbis/9007199254740993');
    expect(response.body.id).toBe('9007199254740993');
    expect((await request('/api/v1/admin/hanbis/9007199254740993/menus?date=2026-11-29', 'PUT', input)).status).toBe(200);
  });
  it('날짜별 페이지를 조회하고 폐업 매장 이력을 유지한다', async () => {
    for (const day of ['2026-11-27', '2026-11-28', date]) {
      await request(`/api/v1/admin/hanbis/${hanbi.id}/menus?date=${day}`, 'PUT', input);
    }
    const first = await request<MenuPageDto>(`/api/v1/hanbis/${hanbi.id}/menus?limit=2`);
    const second = await request<MenuPageDto>(`/api/v1/hanbis/${hanbi.id}/menus?limit=2&cursor=${first.body.nextCursor}`);
    expect([...first.body.items, ...second.body.items].map((item) => item.mealDate)).toEqual([date, '2026-11-28', '2026-11-27']);
    expect(second.body.nextCursor).toBeNull();
    expect((await request<TodayResponseDto>(`/api/v1/hanbis?date=${date}`)).body.hanbis[0].menu?.mealDate).toBe(date);
    await request(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', { isClosed: true });
    expect((await request<TodayResponseDto>(`/api/v1/hanbis?date=${date}`)).body.hanbis).toEqual([]);
    expect((await request<HanbiDto>(`/api/v1/hanbis/${hanbi.id}`)).body.isClosed).toBe(true);
    expect((await request(`/api/v1/hanbis/${hanbi.id}/menus?date=${date}`)).status).toBe(200);
    expect((await request<HanbiDto[]>('/api/v1/admin/hanbis')).body).toHaveLength(1);
  });
  it('요청을 검증하고 기존 좌표와 수정 내용을 병합한다', async () => {
    expect((await request(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', { latitude: 37 })).status).toBe(400);
    expect((await request(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', { latitude: 37, longitude: 127 })).status).toBe(200);
    const renamed = await request<HanbiDto>(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', { name: '새 이름' });
    expect(renamed.body.latitude).toBe(37);
    for (const path of ['/api/v1/hanbis?date=2026-02-30', '/api/v1/hanbis/9223372036854775808',
      `/api/v1/hanbis/${hanbi.id}/menus?limit=51`, `/api/v1/hanbis/${hanbi.id}/menus?cursor=garbage`]) {
      expect((await request(path)).status).toBe(400);
    }
    expect((await request(menuPath(), 'PUT', { ...input, photoUrls: ['https://evil.example/a.jpg'] })).status).toBe(400);
  });
  it('업로드 URL을 발급하고 식단 삭제 시 자식만 함께 삭제한다', async () => {
    const upload = await request<PresignedUploadDto>('/api/v1/admin/uploads/presign', 'POST', { contentType: 'image/png', size: 123 });
    expect(upload.status).toBe(200);
    expect(upload.body.cdnUrl).toContain('/food-photos/');
    await request(menuPath(), 'PUT', input);
    expect((await request(menuPath(), 'DELETE')).status).toBe(204);
    expect((await request(`/api/v1/hanbis/${hanbi.id}/menus?date=${date}`)).status).toBe(404);
    for (const table of ['daily_menu_items', 'daily_menu_photos', 'menu_og_images']) {
      expect((await pool.query(`SELECT * FROM ${table}`)).rows).toHaveLength(0);
    }
  });
  it('OG를 지연 생성하고 동시 요청을 합치며 URL을 재사용한다', async () => {
    const upload = vi.spyOn(storage, 'putObject').mockImplementation(async ({ key }) => storage.url(key));
    await request(menuPath(), 'PUT', input);
    const path = `/api/v1/hanbis/${hanbi.id}/menus/og?date=${date}`;
    const results = await Promise.all([request<MenuOgDto>(path), request<MenuOgDto>(path)]);
    expect(results[0].body.imageUrl).toMatch(/\/og\/[a-f0-9]{64}\.png$/);
    expect(results[0].body).toEqual(results[1].body);
    expect((await request<MenuOgDto>(path)).body).toEqual(results[0].body);
    expect(upload).toHaveBeenCalledTimes(1);
    expect((await read.findByDate(BigInt(hanbi.id), date))?.ogImageUrl).toBe(results[0].body.imageUrl);
  });
  it('식단과 매장명 변경 시 OG 캐시를 무효화한다', async () => {
    vi.spyOn(storage, 'putObject').mockImplementation(async ({ key }) => storage.url(key));
    await request(menuPath(), 'PUT', input);
    const path = `/api/v1/hanbis/${hanbi.id}/menus/og?date=${date}`;
    const first = await request<MenuOgDto>(path);
    await request(menuPath(), 'PUT', { ...input, items: ['새 메뉴'] });
    const second = await request<MenuOgDto>(path);
    expect(second.body.imageUrl).not.toBe(first.body.imageUrl);
    await request(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', { name: '변경한 매장명' });
    expect((await read.findByDate(BigInt(hanbi.id), date))?.ogImageUrl).toBeNull();
    expect((await request<MenuOgDto>(path)).body.imageUrl).not.toBe(second.body.imageUrl);
  });
  it('생성 중 식단이 바뀌면 이전 OG를 게시하지 않는다', async () => {
    await request(menuPath(), 'PUT', input);
    let changed = false;
    const upload = vi.spyOn(storage, 'putObject').mockImplementation(async ({ key }) => {
      if (!changed) {
        changed = true;
        await app.get(MenuService).put(BigInt(hanbi.id), date, menuSchema.parse({ ...input, items: ['생성 중 수정'] }));
      }
      return storage.url(key);
    });
    const result = await app.get(MenuOgService).get(BigInt(hanbi.id), date);
    expect(upload).toHaveBeenCalledTimes(2);
    const current = await read.findByDate(BigInt(hanbi.id), date);
    expect(current?.items).toEqual(['생성 중 수정']);
    expect(current?.ogImageUrl).toBe(result.imageUrl);
    expect(result.imageUrl).not.toBe(storage.url(upload.mock.calls[0][0].key));
  });
  it('R2 실패 시 기본 이미지로 대체하고 다음 요청에서 재시도한다', async () => {
    await request(menuPath(), 'PUT', input);
    const upload = vi.spyOn(storage, 'putObject').mockRejectedValueOnce(new Error('R2 down'))
      .mockImplementation(async ({ key }) => storage.url(key));
    const og = app.get(MenuOgService);
    expect((await og.get(BigInt(hanbi.id), date)).imageUrl).toBeNull();
    expect((await og.get(BigInt(hanbi.id), date)).imageUrl).toContain('/og/');
    expect(upload).toHaveBeenCalledTimes(2);
  });
  it('DB 상태만 점검하고 장애 시 503을 반환한다', async () => {
    expect((await request('/health')).body).toEqual({ status: 'ok', database: true });
    expect((await fetch(`${base}/api/v1/health`)).status).toBe(404);
    expect((await fetch(`${base}/api/hanbis?date=2026-11-29`)).status).toBe(404);
    vi.spyOn(database, 'ping').mockRejectedValueOnce(new Error('DB down'));
    expect((await request('/health')).status).toBe(503);
  });
  it('영업일의 미확인·빈 배열·등록 상태를 구분하고 식단 없는 매장도 조회한다', async () => {
    const path = `/api/v1/admin/hanbis/${hanbi.id}`;
    expect((await request<HanbiDto>(`/api/v1/hanbis/${hanbi.id}`)).body.businessDays).toBeNull();
    expect((await request<HanbiDto>(path, 'PATCH', { businessDays: [] })).body.businessDays).toEqual([]);
    expect((await request<HanbiDto>(path, 'PATCH', { businessDays: [5, 1, 3] })).body.businessDays).toEqual([1, 3, 5]);
    expect((await pool.query('SELECT day FROM hanbi_business_days ORDER BY day')).rows).toEqual([{ day: 1 }, { day: 3 }, { day: 5 }]);
    expect((await request<HanbiDto>(path, 'PATCH', { businessDays: null })).body.businessDays).toBeNull();
    expect((await pool.query('SELECT * FROM hanbi_business_days')).rows).toEqual([]);
    const response = await request<TodayResponseDto>(`/api/v1/hanbis?date=${date}`);
    expect(response.status).toBe(200);
    expect(response.body.hanbis[0].menu).toBeNull();
  });

  it('날짜 쿼리와 자원별 관리자 요청을 검증한다', async () => {
    for (const value of ['', '?date=2026-02-30', '?date=invalid']) {
      expect((await request(`/api/v1/admin/hanbis/${hanbi.id}/menus${value}`, 'PUT', input)).status).toBe(400);
      expect((await request(`/api/v1/admin/hanbis/${hanbi.id}/menus${value}`, 'DELETE')).status).toBe(400);
    }
    expect((await request(`/api/v1/hanbis/${hanbi.id}/menus/og`)).status).toBe(400);
    expect((await request('/api/v1/admin/hanbis', 'POST', { name: '' })).status).toBe(400);
    expect((await request(`/api/v1/admin/hanbis/${hanbi.id}`, 'PATCH', {})).status).toBe(400);
    expect((await request('/api/v1/admin/uploads/presign', 'POST', { contentType: 'image/svg+xml', size: 10 })).status).toBe(400);
    expect((await request('/api/v1/hanbis/999')).status).toBe(404);
  });

  it('후속 마이그레이션이 기존 배열 순서·영업일·OG 캐시를 보존한다', async () => {
    await pool.query('CREATE SCHEMA legacy_upgrade');
    const legacy = new Pool({ connectionString: container.getConnectionUri(), options: '-c search_path=legacy_upgrade' });
    try {
      await legacy.query(await readFile(resolve(import.meta.dirname, '../drizzle/0000_safe_darwin.sql'), 'utf8'));
      await legacy.query("INSERT INTO hanbis (id, name, business_days) VALUES (1, '등록', ARRAY[5,1]), (2, '미확인', NULL), (3, '영업일 없음', ARRAY[]::integer[])");
      await legacy.query("INSERT INTO daily_menus (id, hanbi_id, meal_date, items, source_url, photo_urls, og_image_url, og_image_hash) VALUES (1, 1, '2026-11-29', ARRAY['국','밥','국'], 'https://example.com', ARRAY['https://cdn.example.com/b.jpg','https://cdn.example.com/a.jpg'], 'https://cdn.example.com/og/a.png', 'old-hash')");
      await legacy.query(await readFile(resolve(import.meta.dirname, '../drizzle/0001_fantastic_typhoid_mary.sql'), 'utf8'));
      expect((await legacy.query('SELECT name FROM daily_menu_items ORDER BY position')).rows.map((row) => row.name)).toEqual(['국', '밥', '국']);
      expect((await legacy.query('SELECT url FROM daily_menu_photos ORDER BY position')).rows.map((row) => row.url)).toEqual(['https://cdn.example.com/b.jpg', 'https://cdn.example.com/a.jpg']);
      expect((await legacy.query('SELECT business_days_known FROM hanbis ORDER BY id')).rows).toEqual([{ business_days_known: true }, { business_days_known: false }, { business_days_known: true }]);
      expect((await legacy.query('SELECT day FROM hanbi_business_days ORDER BY day')).rows).toEqual([{ day: 1 }, { day: 5 }]);
      expect((await legacy.query('SELECT content_hash, image_url FROM menu_og_images')).rows).toEqual([{ content_hash: 'old-hash', image_url: 'https://cdn.example.com/og/a.png' }]);
    } finally {
      await legacy.end();
      await pool.query('DROP SCHEMA legacy_upgrade CASCADE');
    }
  });

});
