import { configurationSchema } from '../src/config.js';
import { AppModule } from '../src/app.module.js';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import {
  RedisContainer,
  type StartedRedisContainer,
} from '@testcontainers/redis';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';
import { createClient, type RedisClientType } from 'redis';
import { vi } from 'vitest';
import type { AuthResult, AuthTokenPair } from '@hanbis/contracts/auth';
import { setApiPrefix } from '../src/common/api-prefix.js';
import { UsersService } from '../src/users/users.service.js';

type HttpResponse<T = unknown> = {
  status: number;
  body: T;
  cacheControl: string | null;
};

const accessSecret =
  'test-access-token-secret-that-is-at-least-32-characters';
const refreshSecret =
  'test-refresh-token-secret-that-is-at-least-32-characters';
const issuer = 'hanbis-test';
const audience = 'hanbis-test-client';
const origin = 'http://localhost:3000';

describe('사용자 인증 HTTP e2e (layer2)', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let app: INestApplication;
  let productionApp: INestApplication;
  let pool: Pool;
  let redisClient: RedisClientType;
  let base: string;
  let productionBase: string;

  async function startApp(nodeEnv: 'test' | 'production') {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService(
          configurationSchema.parse({
            ...process.env,
            DATABASE_URL: postgres.getConnectionUri(),
            REDIS_URL: redis.getConnectionUrl(),
            AUTH_ACCESS_TOKEN_SECRET: accessSecret,
            AUTH_REFRESH_TOKEN_SECRET: refreshSecret,
            AUTH_ISSUER: issuer,
            AUTH_AUDIENCE: audience,
            NODE_ENV: nodeEnv,
          }),
        ),
      )
      .compile();
    const instance = module.createNestApplication({ logger: false });
    setApiPrefix(instance);
    await instance.listen(0, '127.0.0.1');
    return { app: instance, base: await instance.getUrl() };
  }

  async function request<T = unknown>(
    path: string,
    method = 'GET',
    body?: unknown,
    options: { token?: string; target?: string } = {},
  ): Promise<HttpResponse<T>> {
    const headers: Record<string, string> = { Origin: origin };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(`${options.target ?? base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      body: (response.status === 204 ? null : await response.json()) as T,
      cacheControl: response.headers.get('cache-control'),
    };
  }

  async function signup(email: string, nickname = '테스트 사용자') {
    return request<AuthResult>('/api/v1/auth/signup', 'POST', {
      email,
      nickname,
      password: '테스트Password!123',
    });
  }

  async function login(email: string, password = '테스트Password!123') {
    return request<AuthResult>('/api/v1/auth/login', 'POST', { email, password });
  }

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('hanbis_test')
      .start();
    redis = await new RedisContainer('redis:8.4-alpine').start();
    pool = new Pool({ connectionString: postgres.getConnectionUri() });
    await migrate(drizzle(pool), {
      migrationsFolder: resolve(import.meta.dirname, '../drizzle'),
    });
    redisClient = createClient({ url: redis.getConnectionUrl() });
    await redisClient.connect();

    const testing = await startApp('test');
    app = testing.app;
    base = testing.base;
    const production = await startApp('production');
    productionApp = production.app;
    productionBase = production.base;
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE users RESTART IDENTITY');
    await redisClient.flushDb();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await productionApp?.close();
    await app?.close();
    if (redisClient?.isOpen) {
      await redisClient.quit();
    }
    await pool?.end();
    await postgres?.stop();
    await redis?.stop();
  });

  it('개발/test 가입은 JWT 세션을 만들고 내 프로필 API는 인증과 no-store를 요구한다', async () => {
    const created = await signup(' Test.User@Example.COM ');
    expect(created.status).toBe(201);
    expect(created.body.user).toMatchObject({
      email: 'test.user@example.com',
      nickname: '테스트 사용자',
    });
    expect(created.body.tokens.accessToken).toEqual(expect.any(String));
    expect(created.body.tokens.refreshToken).toEqual(expect.any(String));
    expect(created.cacheControl).toContain('no-store');

    const profile = await request(`/api/v1/users/${created.body.user.id}`, 'GET', undefined, {
      token: created.body.tokens.accessToken,
    });
    expect(profile.status).toBe(200);
    expect(profile.cacheControl).toContain('no-store');
    expect(profile.body).toMatchObject({
      id: created.body.user.id,
      email: 'test.user@example.com',
      nickname: '테스트 사용자',
    });

    const unauthorized = await request(`/api/v1/users/${created.body.user.id}`);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.cacheControl).toContain('no-store');
    const publicMenus = await request('/api/v1/hanbis?date=2026-12-12');
    expect(publicMenus.cacheControl).toBeNull();
  });

  it('프로필 경로 ID는 유효한 bigint이고 본인 계정만 조회하며 실패 응답도 no-store로 처리한다', async () => {
    const first = await signup('profile-owner@example.com');
    const second = await signup('profile-other@example.com');
    const getProfile = vi.spyOn(app.get(UsersService), 'getProfile');

    const own = await request(`/api/v1/users/${first.body.user.id}`, 'GET', undefined, {
      token: first.body.tokens.accessToken,
    });
    expect(own.status).toBe(200);
    expect(own.cacheControl).toContain('no-store');

    const other = await request(`/api/v1/users/${second.body.user.id}`, 'GET', undefined, {
      token: first.body.tokens.accessToken,
    });
    expect(other.status).toBe(403);
    expect(other.cacheControl).toContain('no-store');
    expect(getProfile).toHaveBeenCalledTimes(1);

    const malformed = await request('/api/v1/users/9223372036854775808', 'GET', undefined, {
      token: first.body.tokens.accessToken,
    });
    expect(malformed.status).toBe(400);
    expect(malformed.cacheControl).toContain('no-store');
    expect(getProfile).toHaveBeenCalledTimes(1);

    const unauthenticated = await request('/api/v1/users/not-an-id');
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.cacheControl).toContain('no-store');

    const unversioned = await fetch(`${base}/api/users/1`, {
      headers: { Authorization: `Bearer ${first.body.tokens.accessToken}` },
    });
    expect(unversioned.status).toBe(404);
  });

  it('로그인은 계정 존재 여부를 숨기고 정규화한 이메일을 받는다', async () => {
    await signup('known@example.com');
    const unknown = await login('missing@example.com', 'wrong-password!123');
    const wrong = await login('known@example.com', 'wrong-password!123');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);

    const loggedIn = await login('KNOWN@example.com');
    expect(loggedIn.status).toBe(200);
    expect(loggedIn.body.tokens.accessToken).toEqual(expect.any(String));
    expect(loggedIn.body.tokens.refreshToken).toEqual(expect.any(String));
  });

  it('refresh 회전은 이전 토큰 재사용을 거부하고 새 세션도 폐기한다', async () => {
    const created = await signup('refresh@example.com');
    const rotated = await request<AuthTokenPair>('/api/v1/auth/refresh', 'POST', {
      refreshToken: created.body.tokens.refreshToken,
    });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(
      created.body.tokens.refreshToken,
    );

    const replay = await request('/api/v1/auth/refresh', 'POST', {
      refreshToken: created.body.tokens.refreshToken,
    });
    expect(replay.status).toBe(401);
    const revoked = await request(`/api/v1/users/${created.body.user.id}`, 'GET', undefined, {
      token: rotated.body.accessToken,
    });
    expect(revoked.status).toBe(401);
  });

  it('logout은 access·refresh 세션을 폐기하고 access 토큰을 refresh로 거부한다', async () => {
    const created = await signup('logout@example.com');
    const accessAsRefresh = await request('/api/v1/auth/refresh', 'POST', {
      refreshToken: created.body.tokens.accessToken,
    });
    expect(accessAsRefresh.status).toBe(401);

    const loggedOut = await request(
      '/api/v1/auth/logout',
      'POST',
      undefined,
      { token: created.body.tokens.accessToken },
    );
    expect(loggedOut.status).toBe(204);
    expect(
      (
        await request(`/api/v1/users/${created.body.user.id}`, 'GET', undefined, {
          token: created.body.tokens.accessToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await request('/api/v1/auth/refresh', 'POST', {
          refreshToken: created.body.tokens.refreshToken,
        })
      ).status,
    ).toBe(401);
  });

  it('production에서도 기존 계정의 로그인·세션·보호 API 접근을 허용한다', async () => {
    const created = await signup('existing-account@example.com');
    const productionLogin = await request<AuthResult>('/api/v1/auth/login', 'POST', {
      email: 'existing-account@example.com',
      password: '테스트Password!123',
    }, { target: productionBase });
    const productionProfile = await request(`/api/v1/users/${created.body.user.id}`, 'GET', undefined, {
      target: productionBase,
      token: created.body.tokens.accessToken,
    });
    const productionRefresh = await request<AuthTokenPair>('/api/v1/auth/refresh', 'POST', {
      refreshToken: created.body.tokens.refreshToken,
    }, { target: productionBase });
    expect(productionLogin.status).toBe(200);
    expect(productionProfile.status).toBe(200);
    expect(productionRefresh.status).toBe(200);
  });

  it('production에서도 기본 가입이 성공하고 계정·세션을 사용할 수 있다', async () => {
    const email = 'production-signup@example.com';
    const response = await request<AuthResult>(
      '/api/v1/auth/signup',
      'POST',
      {
        email,
        nickname: '운영 가입 확인',
        password: '테스트Password!123',
      },
      { target: productionBase },
    );
    expect(response.status).toBe(201);
    expect(response.body.tokens.accessToken).toEqual(expect.any(String));
    expect(response.body.tokens.refreshToken).toEqual(expect.any(String));
    const stored = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    expect(stored.rows).toHaveLength(1);
    const profile = await request(`/api/v1/users/${response.body.user.id}`, 'GET', undefined, {
      target: productionBase,
      token: response.body.tokens.accessToken,
    });
    expect(profile.status).toBe(200);
  });
});
