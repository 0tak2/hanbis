import { AuthEmailService } from '../src/auth/auth-email.service.js';
import { authSessionKey, AuthRedisStore } from '../src/auth/auth-redis.store.js';
import { AuthPasswordService } from '../src/auth/auth-password.service.js';
import { AuthTokenService } from '../src/auth/auth-token.service.js';
import { UsersRepository } from '../src/users/users.repository.js';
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
import { createHash, randomUUID } from 'node:crypto';
import { createClient, type RedisClientType } from 'redis';
import { decodeJwt, decodeProtectedHeader, jwtVerify, SignJWT } from 'jose';
import { vi } from 'vitest';
import type { AuthResult, AuthTokenPair } from '@hanbis/contracts/auth';
import { UsersService } from '../src/users/users.service.js';
import { koreaDate } from '../src/time.js';
import type { HanbiLikePage, TodayResponse } from '@hanbis/contracts/hanbi';

type EmailPurpose = 'signup' | 'password-reset' | 'recovery';
type SentCode = { email: string; code: string; purpose: EmailPurpose };

const adminKey = 'test-admin-key-that-is-at-least-32-characters';
const origin = 'http://localhost:3000';
const accessSecret = 'test-access-token-secret-that-is-at-least-32-characters';
const refreshSecret =
  'test-refresh-token-secret-that-is-at-least-32-characters';

describe('사용자 인증 HTTP e2e', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let app: INestApplication;
  let replicaApp: INestApplication;
  let pool: Pool;
  let redisClient: RedisClientType;
  let base: string;
  let replicaBase: string;
  const sentCodes: SentCode[] = [];
  const emailSender = {
    sendCode: vi.fn(
      async (email: string, code: string, purpose: EmailPurpose) => {
        sentCodes.push({ email, code, purpose });
      },
    ),
  };

  async function request<T = unknown>(
    path: string,
    method = 'GET',
    body?: unknown,
    options: {
      token?: string;
      requestOrigin?: string | null;
      admin?: boolean;
      target?: string;
    } = {},
  ): Promise<{ status: number; body: T; setCookie: string | null; cacheControl: string | null }> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.requestOrigin !== null) {
      headers.Origin = options.requestOrigin ?? origin;
    }
    if (options.admin) {
      headers['x-admin-api-key'] = adminKey;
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
      setCookie: response.headers.get('set-cookie'),
      cacheControl: response.headers.get('cache-control'),
    };
  }

  async function sendCode(purpose: EmailPurpose, email: string) {
    const response = await request<{ message: string }>(
      `/api/v1/auth/${purpose}/send-email-verification`,
      'POST',
      { email },
    );
    expect(response.status).toBe(200);
    expect(response.body.message).toEqual(expect.any(String));
    expect(response.setCookie).toBeNull();
    const sent = [...sentCodes]
      .reverse()
      .find(
        (item) =>
          item.email === email.trim().toLowerCase() && item.purpose === purpose,
      );
    return { response, code: sent?.code };
  }

  async function verifyCode(purpose: EmailPurpose, email: string) {
    const { code } = await sendCode(purpose, email);
    expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const response = await request<{ verificationToken: string }>(
      `/api/v1/auth/${purpose}/verify-email-code`,
      'POST',
      { email, code },
    );
    expect(response.status).toBe(200);
    expect(response.body.verificationToken).toEqual(expect.any(String));
    expect(response.setCookie).toBeNull();
    return response.body.verificationToken;
  }

  async function signup(
    email: string,
    nickname = '테스트 사용자',
    password = '테스트Password!123',
  ) {
    const verificationToken = await verifyCode('signup', email);
    return request<AuthResult>('/api/v1/auth/signup/complete', 'POST', {
      verificationToken,
      nickname,
      password,
    });
  }

  async function login(email: string, password = '테스트Password!123') {
    return request<AuthResult>('/api/v1/auth/login', 'POST', { email, password });
  }

  async function clearState() {
    sentCodes.length = 0;
    emailSender.sendCode.mockClear();
    await pool.query('TRUNCATE user_hanbi_likes, daily_menus, hanbis, users RESTART IDENTITY');
    await redisClient.flushDb();
  }

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('hanbis_test')
      .start();
    redis = await new RedisContainer('redis:8.4-alpine').start();
    const databaseUrl = postgres.getConnectionUri();
    pool = new Pool({ connectionString: databaseUrl });
    await migrate(drizzle(pool), {
      migrationsFolder: resolve(import.meta.dirname, '../drizzle'),
    });
    redisClient = createClient({ url: redis.getConnectionUrl() });
    await redisClient.connect();
    const testingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService(
          configurationSchema.parse({
            ...process.env,
            DATABASE_URL: databaseUrl,
            REDIS_URL: redis.getConnectionUrl(),
          }),
        ),
      )
      .overrideProvider(AuthEmailService)
      .useValue(emailSender)
      .compile();
    app = testingModule.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();

    const replicaModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService(
          configurationSchema.parse({
            ...process.env,
            DATABASE_URL: databaseUrl,
            REDIS_URL: redis.getConnectionUrl(),
            NODE_ENV: 'production',
          }),
        ),
      )
      .overrideProvider(AuthEmailService)
      .useValue(emailSender)
      .compile();
    replicaApp = replicaModule.createNestApplication({ logger: false });
    await replicaApp.listen(0, '127.0.0.1');
    replicaBase = await replicaApp.getUrl();
  });

  beforeEach(clearState);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await replicaApp?.close();
    await app?.close();
    if (redisClient?.isOpen) {
      await redisClient.quit();
    }
    await pool?.end();
    await postgres?.stop();
    await redis?.stop();
  });

  it('즐겨찾기를 본인만 등록하고 해제할 수 있으며 중복 요청은 멱등적이다', async () => {
    const owner = await signup('likes-owner@example.com');
    const other = await signup('likes-other@example.com');
    const { rows: [hanbi] } = await pool.query("INSERT INTO hanbis(name) VALUES ('즐겨찾기 매장') RETURNING id");
    const path = `/api/v1/users/${owner.body.user.id}/likes/hanbis/${hanbi.id}`;
    const token = owner.body.tokens.accessToken;
    expect((await request(path, 'POST')).status).toBe(401);
    expect((await request(path, 'POST', undefined, { token: other.body.tokens.accessToken })).status).toBe(403);
    expect((await request(path, 'POST', undefined, { token, requestOrigin: 'https://other.example.com' })).status).toBe(403);
    expect((await request(path.replace(/\/[^/]+$/, '/999'), 'POST', undefined, { token })).status).toBe(404);
    expect((await request(path.replace(/\/[^/]+$/, '/0'), 'POST', undefined, { token })).status).toBe(400);
    const results = await Promise.all([request(path, 'POST', undefined, { token }), request(path, 'POST', undefined, { token })]);
    expect(results.map(({ status }) => status)).toEqual([204, 204]);
    expect(results[0].cacheControl).toContain('no-store');
    expect((await pool.query('SELECT * FROM user_hanbi_likes')).rows).toHaveLength(1);
    expect((await request(path, 'DELETE', undefined, { token: other.body.tokens.accessToken })).status).toBe(403);
    expect((await request(path, 'DELETE', undefined, { token })).status).toBe(204);
    expect((await request(path, 'DELETE', undefined, { token })).status).toBe(204);
    expect((await pool.query('SELECT * FROM user_hanbi_likes')).rows).toHaveLength(0);
  });

  it('즐겨찾기는 계정 탈퇴 중 유지되고 영구 삭제 때 함께 정리된다', async () => {
    const owner = await signup('likes-purge@example.com');
    const { rows: [hanbi] } = await pool.query("INSERT INTO hanbis(name) VALUES ('즐겨찾기 매장') RETURNING id");
    const userPath = `/api/v1/users/${owner.body.user.id}`;
    const token = owner.body.tokens.accessToken;
    expect((await request(`${userPath}/likes/hanbis/${hanbi.id}`, 'POST', undefined, { token })).status).toBe(204);
    expect((await request(userPath, 'DELETE', { currentPassword: '테스트Password!123' }, { token })).status).toBe(204);
    expect((await pool.query('SELECT * FROM user_hanbi_likes')).rows).toHaveLength(1);
    expect((await request('/api/v1/admin/users/purge', 'POST', { withdrawnBefore: '2099-01-01T00:00:00.000Z' }, { admin: true })).status).toBe(200);
    expect((await pool.query('SELECT * FROM user_hanbi_likes')).rows).toHaveLength(0);
  });

  it('즐겨찾기 목록은 본인 매장만 최근 등록순으로 오늘 식단과 함께 조회한다', async () => {
    const owner = await signup('likes-page@example.com');
    const other = await signup('likes-page-other@example.com');
    const { rows: [first, second, third] } = await pool.query("INSERT INTO hanbis(name, is_closed) VALUES ('첫 매장', false), ('둘째 매장', true), ('셋째 매장', false) RETURNING id");
    const date = koreaDate();
    await pool.query("INSERT INTO daily_menus(hanbi_id, meal_date, source_url) VALUES ($1, $2, 'https://example.com/today'), ($3, $2::date - 1, 'https://example.com/yesterday')",
      [first.id, date, second.id]);
    const path = `/api/v1/users/${owner.body.user.id}/likes/hanbis`;
    const token = owner.body.tokens.accessToken;
    for (const hanbi of [first, second]) {
      expect((await request(`${path}/${hanbi.id}`, 'POST', undefined, { token })).status).toBe(204);
    }
    expect((await request(`/api/v1/users/${other.body.user.id}/likes/hanbis/${third.id}`, 'POST', undefined, { token: other.body.tokens.accessToken })).status).toBe(204);
    expect((await request(path)).status).toBe(401);
    expect((await request(path, 'GET', undefined, { token: other.body.tokens.accessToken })).status).toBe(403);
    expect((await request(`${path}?cursor=invalid`, 'GET', undefined, { token })).status).toBe(400);
    expect((await request(`${path}?limit=51`, 'GET', undefined, { token })).status).toBe(400);
    const page = await request<HanbiLikePage>(`${path}?limit=1`, 'GET', undefined, { token });
    expect(page.body.items).toMatchObject([{ id: second.id, isClosed: true, menu: null }]);
    expect(page.body.nextCursor).toBeTruthy();
    expect(page.cacheControl).toContain('no-store');
    const next = await request<HanbiLikePage>(`${path}?limit=1&cursor=${page.body.nextCursor}`, 'GET', undefined, { token });
    expect(next.body.items).toMatchObject([{ id: first.id, menu: { mealDate: date } }]);
    expect(next.body.nextCursor).toBeNull();
  });

  it('오늘 식단은 인증된 사용자별로 즐겨찾기 상태를 반환한다', async () => {
    const owner = await signup('today-owner@example.com');
    const other = await signup('today-other@example.com');
    const { rows: [first, second] } = await pool.query("INSERT INTO hanbis(name) VALUES ('A매장'), ('B매장') RETURNING id");
    const token = owner.body.tokens.accessToken;
    expect((await request(`/api/v1/users/${owner.body.user.id}/likes/hanbis/${first.id}`, 'POST', undefined, { token })).status).toBe(204);
    const path = '/api/v1/hanbis';
    const liked = await request<TodayResponse>(path, 'GET', undefined, { token });
    expect(liked.body.hanbis).toMatchObject([{ id: first.id, isLiked: true }, { id: second.id, isLiked: false }]);
    expect(liked.cacheControl).toContain('no-store');
    for (const otherToken of [undefined, other.body.tokens.accessToken]) {
      const result = await request<TodayResponse>(path, 'GET', undefined, { token: otherToken });
      expect(result.body.hanbis.map(({ isLiked }) => isLiked)).toEqual([false, false]);
    }
    expect((await request(path, 'GET', undefined, { token: 'invalid' })).status).toBe(401);
  });

  it('메일 주소를 정규화하고 salted PHC 해시와 JWT 쌍을 발급한다', async () => {
    const response = await signup('  Test.User@Example.COM  ', '테스트 사용자');
    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      email: 'test.user@example.com',
      nickname: '테스트 사용자',
    });
    expect(response.body.user.id).toMatch(/^\d+$/);
    expect(response.body.user.emailVerifiedAt).toEqual(expect.any(String));
    expect(response.setCookie).toBeNull();

    const stored = await pool.query(
      'SELECT email, password_hash, email_verified_at, security_stamp, withdrawn_at FROM users WHERE id = $1',
      [response.body.user.id],
    );
    expect(stored.rows[0]).toMatchObject({
      email: 'test.user@example.com',
      withdrawn_at: null,
    });
    expect(stored.rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(stored.rows[0].email_verified_at).toBeInstanceOf(Date);

    const second = await signup('second@example.com');
    const secondHash = (
      await pool.query('SELECT password_hash FROM users WHERE id = $1', [
        second.body.user.id,
      ])
    ).rows[0].password_hash;
    expect(secondHash).not.toBe(stored.rows[0].password_hash);

    const access = decodeJwt(response.body.tokens.accessToken);
    const refresh = decodeJwt(response.body.tokens.refreshToken);
    expect(decodeProtectedHeader(response.body.tokens.accessToken).alg).toBe(
      'HS256',
    );
    expect(decodeProtectedHeader(response.body.tokens.refreshToken).alg).toBe(
      'HS256',
    );
    expect(
      (
        await jwtVerify(
          response.body.tokens.accessToken,
          new TextEncoder().encode(accessSecret),
          {
            algorithms: ['HS256'],
            issuer: 'hanbis-test',
            audience: 'hanbis-test-client',
          },
        )
      ).payload,
    ).toMatchObject({ type: 'access' });
    expect(
      (
        await jwtVerify(
          response.body.tokens.refreshToken,
          new TextEncoder().encode(refreshSecret),
          {
            algorithms: ['HS256'],
            issuer: 'hanbis-test',
            audience: 'hanbis-test-client',
          },
        )
      ).payload,
    ).toMatchObject({ type: 'refresh' });
    expect(access).toMatchObject({
      iss: 'hanbis-test',
      aud: 'hanbis-test-client',
      sub: response.body.user.id,
      type: 'access',
    });
    expect(refresh).toMatchObject({
      iss: 'hanbis-test',
      aud: 'hanbis-test-client',
      sub: response.body.user.id,
      type: 'refresh',
      sid: access.sid,
    });
    expect(access.exp! - access.iat!).toBe(300);
    expect(refresh.exp! - refresh.iat!).toBe(604800);
    expect(access.sid).toEqual(expect.any(String));
    expect(access.jti).not.toBe(refresh.jti);
  });

  it('만료됐거나 서명 설정이 맞지 않는 access JWT를 거부한다', async () => {
    const loggedIn = await signup('jwt-check@example.com');
    const payload = decodeJwt(loggedIn.body.tokens.accessToken);
    const now = Math.floor(Date.now() / 1000);
    const token = (options: {
      issuer?: string;
      audience?: string;
      secret?: string;
      exp?: number;
    }) =>
      new SignJWT({ type: 'access', sid: payload.sid, stamp: payload.stamp })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(options.issuer ?? 'hanbis-test')
        .setAudience(options.audience ?? 'hanbis-test-client')
        .setSubject(payload.sub!)
        .setJti(`invalid-${randomUUID()}`)
        .setIssuedAt(options.exp ? now - 600 : now)
        .setExpirationTime(options.exp ?? now + 120)
        .sign(new TextEncoder().encode(options.secret ?? accessSecret));
    const expired = await token({ exp: now - 300 });
    const wrongIssuer = await token({ issuer: 'another-issuer' });
    const wrongAudience = await token({ audience: 'another-client' });
    const wrongKey = await token({
      secret: 'incorrect-access-secret-that-is-long-enough',
    });

    for (const accessToken of [expired, wrongIssuer, wrongAudience, wrongKey]) {
      expect(
        (
          await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
            token: accessToken,
          })
        ).status,
      ).toBe(401);
    }
  });

  it('로그인은 실패 사유를 감추고 사용자 프로필을 인증 토큰으로 읽는다', async () => {
    const created = await signup('known@example.com');
    const unknown = await login('unknown@example.com', 'wrong-password!123');
    const wrong = await login('known@example.com', 'wrong-password!123');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.cacheControl).toContain('no-store');
    expect(wrong.cacheControl).toContain('no-store');
    expect(unknown.body).toEqual(wrong.body);

    const loggedIn = await login('KNOWN@example.com');
    const productionLogin = await request<AuthResult>('/api/v1/auth/login', 'POST', {
      email: 'KNOWN@example.com',
      password: '테스트Password!123',
    }, { target: replicaBase });
    expect(loggedIn.status).toBe(200);
    expect(productionLogin.status).toBe(200);
    expect(loggedIn.cacheControl).toContain('no-store');
    expect(loggedIn.body.tokens.accessToken).toEqual(expect.any(String));
    expect(loggedIn.setCookie).toBeNull();
    const profile = await request(`/api/v1/users/${created.body.user.id}`, 'GET', undefined, {
      token: loggedIn.body.tokens.accessToken,
    });
    expect(profile.status).toBe(200);
    expect(profile.cacheControl).toContain('no-store');
    expect(profile.body).toMatchObject({
      id: created.body.user.id,
      email: 'known@example.com',
      nickname: '테스트 사용자',
    });
    const unauthorized = await request(`/api/v1/users/${created.body.user.id}`);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.cacheControl).toContain('no-store');
    const publicMenus = await request('/api/v1/hanbis?date=2026-12-12');
    expect(publicMenus.cacheControl).toBeNull();
  });

  it('프로필 경로 ID는 본인만 조회할 수 있고 잘못된 ID는 400으로 거부한다', async () => {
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

    const unversioned = await fetch(`${base}/api/users/${first.body.user.id}`, {
      headers: { Authorization: `Bearer ${first.body.tokens.accessToken}` },
    });
    expect(unversioned.status).toBe(404);
  });

  it('회원가입 요청과 verify 응답은 등록 여부를 드러내지 않는다', async () => {
    await signup('present@example.com');
    const oldCode = sentCodes.find(
      (item) =>
        item.email === 'present@example.com' && item.purpose === 'signup',
    )!.code;
    await redisClient.flushDb();
    const known = await sendCode('signup', 'present@example.com');
    const unknown = await sendCode('signup', 'missing@example.com');
    expect(known.response.body).toEqual(unknown.response.body);
    expect(known.response.body.message).toBe('메일함을 확인해 주세요. 인증 메일이 도착하지 않으면 잠시 후 다시 요청해 주세요.');
    const existingWrongCode = oldCode === 'A'.repeat(22) ? 'B'.repeat(22) : 'A'.repeat(22);
    const unknownWrongCode = unknown.code === 'A'.repeat(22) ? 'B'.repeat(22) : 'A'.repeat(22);
    const existingVerification = await request(
      '/api/v1/auth/signup/verify-email-code',
      'POST',
      { email: 'present@example.com', code: existingWrongCode },
    );
    const unknownVerification = await request(
      '/api/v1/auth/signup/verify-email-code',
      'POST',
      { email: 'missing@example.com', code: unknownWrongCode },
    );
    expect(existingVerification.status).toBe(unknownVerification.status);
    expect(existingVerification.body).toEqual(unknownVerification.body);
    expect(
      (
        await pool.query('SELECT id FROM users WHERE email = $1', [
          'present@example.com',
        ])
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await pool.query('SELECT id FROM users WHERE email = $1', [
          'missing@example.com',
        ])
      ).rows,
    ).toHaveLength(0);
  });


  it('가입 코드는 Redis에 목적과 이메일을 포함한 SHA-256 값으로만 저장한다', async () => {
    const email = 'digest@example.com';
    const { code } = await sendCode('signup', email);
    expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const hash = (value: string) => createHash('sha256').update(value).digest('hex');
    const stored = await redisClient.get(`auth:challenge:signup:${hash(email)}`);
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!).digest).toBe(hash(`signup:${email}:${code}`));
    expect(stored).not.toContain(code!);
    expect((await request('/api/v1/auth/signup/request', 'POST', { email })).status).toBe(404);
    expect((await request('/api/v1/auth/signup/verify', 'POST', { email, code })).status).toBe(404);
  });

  it('인증 코드 오류 다섯 번 뒤에는 같은 코드를 사용할 수 없다', async () => {
    await sendCode('signup', 'locked@example.com');
    const correctCode = sentCodes[0].code;
    const wrongCode = correctCode === 'A'.repeat(22) ? 'B'.repeat(22) : 'A'.repeat(22);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request('/api/v1/auth/signup/verify-email-code', 'POST', {
        email: 'locked@example.com',
        code: wrongCode,
      });
    }
    const locked = await request('/api/v1/auth/signup/verify-email-code', 'POST', {
      email: 'locked@example.com',
      code: correctCode,
    });
    expect(locked.status).toBe(400);
    expect((await pool.query('SELECT * FROM users')).rows).toHaveLength(0);
  });

  it('refresh 회전 후 이전 토큰 재사용은 해당 세션을 폐기한다', async () => {
    const loggedIn = await signup('rotate@example.com');
    const rotated = await request<AuthTokenPair>('/api/v1/auth/refresh', 'POST', {
      refreshToken: loggedIn.body.tokens.refreshToken,
    });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(
      loggedIn.body.tokens.refreshToken,
    );
    const reused = await request('/api/v1/auth/refresh', 'POST', {
      refreshToken: loggedIn.body.tokens.refreshToken,
    });
    expect(reused.status).toBe(401);
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: rotated.body.accessToken,
        })
      ).status,
    ).toBe(401);
  });

  it('동시 refresh 요청은 하나만 회전하고 재사용 감지 시 새 토큰도 폐기한다', async () => {
    const loggedIn = await signup('parallel-refresh@example.com');
    const refresh = () =>
      request<AuthTokenPair>('/api/v1/auth/refresh', 'POST', {
        refreshToken: loggedIn.body.tokens.refreshToken,
      });
    const results = await Promise.all([refresh(), refresh()]);
    expect(
      results
        .map((result) => result.status)
        .sort((left, right) => left - right),
    ).toEqual([200, 401]);
    const winner = results.find((result) => result.status === 200)!;
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: winner.body.accessToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await request('/api/v1/auth/refresh', 'POST', {
          refreshToken: winner.body.refreshToken,
        })
      ).status,
    ).toBe(401);
  });

  it('access 토큰은 refresh 용도로 쓸 수 없고 로그아웃은 Redis 세션을 폐기한다', async () => {
    const loggedIn = await signup('logout@example.com');
    expect(
      (
        await request('/api/v1/auth/refresh', 'POST', {
          refreshToken: loggedIn.body.tokens.accessToken,
        })
      ).status,
    ).toBe(401);
    const logout = await request('/api/v1/auth/logout', 'POST', undefined, {
      token: loggedIn.body.tokens.accessToken,
    });
    expect(logout.status).toBe(204);
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: loggedIn.body.tokens.accessToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await request('/api/v1/auth/refresh', 'POST', {
          refreshToken: loggedIn.body.tokens.refreshToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: loggedIn.body.tokens.refreshToken,
        })
      ).status,
    ).toBe(401);
  });

  it('다른 API 인스턴스도 Redis 로그아웃 상태를 반영한다', async () => {
    const loggedIn = await signup('replica@example.com');
    const headers = {
      Authorization: `Bearer ${loggedIn.body.tokens.accessToken}`,
    };
    const before = await fetch(`${replicaBase}/api/v1/users/${loggedIn.body.user.id}`, { headers });
    expect(before.status).toBe(200);

    expect(
      (
        await request('/api/v1/auth/logout', 'POST', undefined, {
          token: loggedIn.body.tokens.accessToken,
        })
      ).status,
    ).toBe(204);
    const after = await fetch(`${replicaBase}/api/v1/users/${loggedIn.body.user.id}`, { headers });
    expect(after.status).toBe(401);
  });

  it('동일한 인증 코드는 동시 검증에서도 하나의 검증 토큰만 발급한다', async () => {
    const email = 'concurrent-verification@example.com';
    const { code } = await sendCode('signup', email);
    expect(code).toBeDefined();
    const results = await Promise.all(
      [1, 2].map(() => request('/api/v1/auth/signup/verify-email-code', 'POST', { email, code })),
    );
    expect(results.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 400]);
  });

  it('메일 전송 장애에도 회원가입 요청의 일반 응답을 유지한다', async () => {
    const baseline = await request<{ message: string }>(
      '/api/v1/auth/signup/send-email-verification',
      'POST',
      { email: 'mail-baseline@example.com' },
    );
    sentCodes.length = 0;
    emailSender.sendCode.mockRejectedValueOnce(new Error('Resend unavailable'));
    const response = await request<{ message: string }>(
      '/api/v1/auth/signup/send-email-verification',
      'POST',
      { email: 'mail-failure@example.com' },
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual(baseline.body);
    expect(sentCodes).toHaveLength(0);
  });

  it('사용자 변경은 Origin을 요구하고 비밀번호 변경은 모든 이전 access token을 폐기한다', async () => {
    const loggedIn = await signup('profile@example.com');
    const token = loggedIn.body.tokens.accessToken;
    const secondSession = await login('profile@example.com');
    expect(
      (
        await request(
          `/api/v1/users/${loggedIn.body.user.id}`,
          'PATCH',
          { nickname: '변경 이름' },
          { token, requestOrigin: null },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await request(
          `/api/v1/users/${loggedIn.body.user.id}`,
          'PATCH',
          { nickname: '변경 이름' },
          { token, requestOrigin: 'https://attacker.example' },
        )
      ).status,
    ).toBe(403);
    const changed = await request<{ nickname: string }>(
      `/api/v1/users/${loggedIn.body.user.id}`,
      'PATCH',
      { nickname: '변경 이름' },
      { token },
    );
    expect(changed.status).toBe(200);
    expect(changed.body.nickname).toBe('변경 이름');

    const wrongPassword = await request(
      `/api/v1/users/${loggedIn.body.user.id}/password`,
      'POST',
      {
        currentPassword: 'wrong-password',
        newPassword: '새로운Passphrase!123',
      },
      { token },
    );
    expect(wrongPassword.status).toBe(400);
    const updated = await request(
      `/api/v1/users/${loggedIn.body.user.id}/password`,
      'POST',
      {
        currentPassword: '테스트Password!123',
        newPassword: '새로운Passphrase!123',
      },
      { token },
    );
    expect(updated.status).toBe(204);
    const sessionId = decodeJwt(token).sid as string;
    expect(await redisClient.get(authSessionKey(sessionId))).not.toBeNull();
    expect((await request('/api/v1/auth/refresh', 'POST', {
      refreshToken: loggedIn.body.tokens.refreshToken,
    })).status).toBe(401);
    expect(
      (await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, { token })).status,
    ).toBe(401);
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: secondSession.body.tokens.accessToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (await login('profile@example.com', '새로운Passphrase!123')).status,
    ).toBe(200);
  });

  it('프로필·비밀번호·탈퇴 경로 ID가 다른 계정이면 서비스 호출 전에 403으로 거부한다', async () => {
    const owner = await signup('account-owner@example.com');
    const other = await signup('account-other@example.com');
    const usersService = app.get(UsersService);
    const updateProfile = vi.spyOn(usersService, 'updateProfile');
    const changePassword = vi.spyOn(usersService, 'changePassword');
    const withdraw = vi.spyOn(usersService, 'withdraw');

    const changed = await request(`/api/v1/users/${owner.body.user.id}`, 'PATCH', {
      nickname: '권한 없는 변경',
    }, { token: other.body.tokens.accessToken });
    const password = await request(`/api/v1/users/${owner.body.user.id}/password`, 'POST', {
      currentPassword: '테스트Password!123',
      newPassword: '새로운Password!456',
    }, { token: other.body.tokens.accessToken });
    const deleted = await request(`/api/v1/users/${owner.body.user.id}`, 'DELETE', {
      currentPassword: '테스트Password!123',
    }, { token: other.body.tokens.accessToken });

    expect(changed.status).toBe(403);
    expect(password.status).toBe(403);
    expect(deleted.status).toBe(403);
    expect(changed.cacheControl).toContain('no-store');
    expect(password.cacheControl).toContain('no-store');
    expect(deleted.cacheControl).toContain('no-store');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(changePassword).not.toHaveBeenCalled();
    expect(withdraw).not.toHaveBeenCalled();
    expect((await login('account-owner@example.com')).status).toBe(200);
  });

  it('비밀번호 재설정은 계정 유무를 감추고 인증 후 세션을 무효화한다', async () => {
    const loggedIn = await signup('reset@example.com');
    const known = await sendCode('password-reset', 'reset@example.com');
    const unknown = await sendCode('password-reset', 'absent@example.com');
    expect(known.response.body).toEqual(unknown.response.body);
    expect(known.response.body.message).toBe('메일함을 확인해 주세요. 인증 메일이 도착하지 않으면 잠시 후 다시 요청해 주세요.');
    expect(
      sentCodes.filter((item) => item.purpose === 'password-reset'),
    ).toHaveLength(1);

    const verificationToken = await request<{ verificationToken: string }>(
      '/api/v1/auth/password-reset/verify-email-code',
      'POST',
      {
        email: 'reset@example.com',
        code: sentCodes.find((item) => item.purpose === 'password-reset')!.code,
      },
    );
    expect(verificationToken.status).toBe(200);
    expect(
      (
        await request('/api/v1/auth/password-reset/complete', 'POST', {
          verificationToken: verificationToken.body.verificationToken,
          newPassword: '변경된Password!456',
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await request('/api/v1/auth/password-reset/complete', 'POST', {
          verificationToken: verificationToken.body.verificationToken,
          newPassword: '또다른Password!789',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: loggedIn.body.tokens.accessToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (await login('reset@example.com', '변경된Password!456')).status,
    ).toBe(200);
  });

  it('비밀번호 변경 뒤에는 이전 securityStamp에 묶인 reset grant를 거부한다', async () => {
    const loggedIn = await signup('stale-reset@example.com');
    await sendCode('password-reset', 'stale-reset@example.com');
    const code = sentCodes.find(
      (item) => item.purpose === 'password-reset',
    )!.code;
    const verified = await request<{ verificationToken: string }>(
      '/api/v1/auth/password-reset/verify-email-code',
      'POST',
      { email: 'stale-reset@example.com', code },
    );
    expect(verified.status).toBe(200);

    const changed = await request(
      `/api/v1/users/${loggedIn.body.user.id}/password`,
      'POST',
      {
        currentPassword: '테스트Password!123',
        newPassword: '사용자변경Password!456',
      },
      { token: loggedIn.body.tokens.accessToken },
    );
    expect(changed.status).toBe(204);
    const grantKey = 'auth:grant:' + createHash('sha256').update(verified.body.verificationToken).digest('hex');
    expect(await redisClient.get(grantKey)).not.toBeNull();
    expect(
      (
        await request('/api/v1/auth/password-reset/complete', 'POST', {
          verificationToken: verified.body.verificationToken,
          newPassword: '오래된grantPassword!789',
        })
      ).status,
    ).toBe(400);
    expect(
      (await login('stale-reset@example.com', '사용자변경Password!456')).status,
    ).toBe(200);
  });

  it('withdrawn 계정은 로그인이 막히고 인증된 복구가 새 비밀번호로 복원한다', async () => {
    const loggedIn = await signup('restore@example.com');
    const withdrawn = await request(
      `/api/v1/users/${loggedIn.body.user.id}`,
      'DELETE',
      { currentPassword: '테스트Password!123' },
      { token: loggedIn.body.tokens.accessToken },
    );
    expect(withdrawn.status).toBe(204);
    expect((await login('restore@example.com')).status).toBe(401);
    expect(
      (
        await pool.query('SELECT withdrawn_at FROM users WHERE email = $1', [
          'restore@example.com',
        ])
      ).rows[0].withdrawn_at,
    ).toBeInstanceOf(Date);

    const known = await sendCode('recovery', 'restore@example.com');
    const unknown = await sendCode('recovery', 'never@example.com');
    expect(known.response.body).toEqual(unknown.response.body);
    expect(known.response.body.message).toBe('메일함을 확인해 주세요. 인증 메일이 도착하지 않으면 잠시 후 다시 요청해 주세요.');
    const code = sentCodes.find((item) => item.purpose === 'recovery')!.code;
    const verified = await request<{ verificationToken: string }>(
      '/api/v1/auth/recovery/verify-email-code',
      'POST',
      { email: 'restore@example.com', code },
    );
    expect(verified.status).toBe(200);
    const restored = await request<AuthResult>(
      '/api/v1/auth/recovery/complete',
      'POST',
      {
        verificationToken: verified.body.verificationToken,
        newPassword: '복원된Password!789',
      },
    );
    expect(restored.status).toBe(200);
    expect(restored.body.user.email).toBe('restore@example.com');
    const restoredRow = (
      await pool.query(
        'SELECT withdrawn_at, security_stamp FROM users WHERE email = $1',
        ['restore@example.com'],
      )
    ).rows[0];
    expect(restoredRow.withdrawn_at).toBeNull();
    expect(restoredRow.security_stamp).toBeGreaterThan(0);
    expect(
      (await login('restore@example.com', '복원된Password!789')).status,
    ).toBe(200);
  });

  it('purge 뒤 같은 이메일로 다시 가입해도 예전 recovery grant는 새 계정에 적용되지 않는다', async () => {
    const withdrawn = await signup(
      'rejoin@example.com',
      '기존 사용자',
      '기존계정Password!123',
    );
    await request(
      `/api/v1/users/${withdrawn.body.user.id}`,
      'DELETE',
      { currentPassword: '기존계정Password!123' },
      { token: withdrawn.body.tokens.accessToken },
    );
    await sendCode('recovery', 'rejoin@example.com');
    const code = sentCodes.find((item) => item.purpose === 'recovery')!.code;
    const verified = await request<{ verificationToken: string }>(
      '/api/v1/auth/recovery/verify-email-code',
      'POST',
      { email: 'rejoin@example.com', code },
    );
    expect(verified.status).toBe(200);

    const purge = await request<{ deletedCount: number }>(
      '/api/v1/admin/users/purge',
      'POST',
      { withdrawnBefore: '2099-01-01T00:00:00.000Z', limit: 10 },
      { admin: true },
    );
    expect(purge.body.deletedCount).toBe(1);
    const signupEmailHash = createHash('sha256')
      .update('rejoin@example.com')
      .digest('hex');
    await redisClient.del(`auth:cooldown:signup:${signupEmailHash}`);
    const rejoined = await signup('rejoin@example.com');
    expect(rejoined.status).toBe(201);

    const staleRecovery = await request('/api/v1/auth/recovery/complete', 'POST', {
      verificationToken: verified.body.verificationToken,
      newPassword: '오래된복구Password!789',
    });
    expect(staleRecovery.status).toBeGreaterThanOrEqual(400);
    expect(
      (await login('rejoin@example.com', '테스트Password!123')).status,
    ).toBe(200);
    expect(
      (await login('rejoin@example.com', '오래된복구Password!789')).status,
    ).toBe(401);
  });

  it('관리자 purge는 인증을 요구하고 withdrawn 사용자만 제거한다', async () => {
    const active = await signup('active@example.com');
    const withdrawn = await signup('withdrawn@example.com');
    await request(
      `/api/v1/users/${withdrawn.body.user.id}`,
      'DELETE',
      { currentPassword: '테스트Password!123' },
      { token: withdrawn.body.tokens.accessToken },
    );
    const body = { withdrawnBefore: '2099-01-01T00:00:00.000Z', limit: 10 };
    expect((await request('/api/v1/admin/users/purge', 'POST', body)).status).toBe(
      401,
    );
    const result = await request<{
      deletedCount: number;
      nextCursor: string | null;
    }>('/api/v1/admin/users/purge', 'POST', body, { admin: true });
    expect(result.status).toBe(200);
    expect(result.body.deletedCount).toBe(1);
    expect(result.body.nextCursor).toBeNull();
    expect(
      (await pool.query('SELECT email FROM users ORDER BY email')).rows,
    ).toEqual([{ email: 'active@example.com' }]);
    expect(
      (
        await request(`/api/v1/users/${active.body.user.id}`, 'GET', undefined, {
          token: active.body.tokens.accessToken,
        })
      ).status,
    ).toBe(200);
  });

  it('관리자 purge 페이지는 cursor를 이어서 withdrawn 행만 삭제한다', async () => {
    for (const email of [
      'purge-a@example.com',
      'purge-b@example.com',
      'purge-c@example.com',
    ]) {
      const user = await signup(email);
      const response = await request(
        `/api/v1/users/${user.body.user.id}`,
        'DELETE',
        { currentPassword: '테스트Password!123' },
        { token: user.body.tokens.accessToken },
      );
      expect(response.status).toBe(204);
    }

    const first = await request<{
      deletedCount: number;
      nextCursor: string | null;
    }>(
      '/api/v1/admin/users/purge',
      'POST',
      { withdrawnBefore: '2099-01-01T00:00:00.000Z', limit: 1 },
      { admin: true },
    );
    expect(first.body.deletedCount).toBe(1);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const second = await request<{
      deletedCount: number;
      nextCursor: string | null;
    }>(
      '/api/v1/admin/users/purge',
      'POST',
      {
        withdrawnBefore: '2099-01-01T00:00:00.000Z',
        limit: 1,
        cursor: first.body.nextCursor!,
      },
      { admin: true },
    );
    expect(second.body.deletedCount).toBe(1);
    expect(second.body.nextCursor).toEqual(expect.any(String));
    const third = await request<{
      deletedCount: number;
      nextCursor: string | null;
    }>(
      '/api/v1/admin/users/purge',
      'POST',
      {
        withdrawnBefore: '2099-01-01T00:00:00.000Z',
        limit: 1,
        cursor: second.body.nextCursor!,
      },
      { admin: true },
    );
    expect(third.body.deletedCount).toBe(1);
    expect(third.body.nextCursor).toEqual(expect.any(String));
    const fourth = await request<{
      deletedCount: number;
      nextCursor: string | null;
    }>(
      '/api/v1/admin/users/purge',
      'POST',
      {
        withdrawnBefore: '2099-01-01T00:00:00.000Z',
        limit: 1,
        cursor: third.body.nextCursor!,
      },
      { admin: true },
    );
    expect(fourth.body).toEqual({ deletedCount: 0, nextCursor: null });
    expect((await pool.query('SELECT * FROM users')).rows).toHaveLength(0);
  });

  it('동시 복구와 purge는 사용자를 활성화하거나 삭제하며 활성 사용자를 지우지 않는다', async () => {
    const withdrawn = await signup('restore-purge-race@example.com');
    await request(
      `/api/v1/users/${withdrawn.body.user.id}`,
      'DELETE',
      { currentPassword: '테스트Password!123' },
      { token: withdrawn.body.tokens.accessToken },
    );
    await sendCode('recovery', 'restore-purge-race@example.com');
    const code = sentCodes.find((item) => item.purpose === 'recovery')!.code;
    const verified = await request<{ verificationToken: string }>(
      '/api/v1/auth/recovery/verify-email-code',
      'POST',
      { email: 'restore-purge-race@example.com', code },
    );
    const [purged, restored] = await Promise.all([
      request<{ deletedCount: number }>(
        '/api/v1/admin/users/purge',
        'POST',
        { withdrawnBefore: '2099-01-01T00:00:00.000Z', limit: 10 },
        { admin: true },
      ),
      request<AuthResult>('/api/v1/auth/recovery/complete', 'POST', {
        verificationToken: verified.body.verificationToken,
        newPassword: '복구racePassword!123',
      }),
    ]);
    const row = (
      await pool.query('SELECT withdrawn_at FROM users WHERE email = $1', [
        'restore-purge-race@example.com',
      ])
    ).rows[0];

    if (restored.status === 200) {
      expect(purged.body.deletedCount).toBe(0);
      expect(row?.withdrawn_at).toBeNull();
    } else {
      expect(purged.body.deletedCount).toBe(1);
      expect(row).toBeUndefined();
    }
  });

  it('Redis 또는 사용자 저장소 장애 때 인증을 실패시키고 공개 식단 조회는 유지한다', async () => {
    const loggedIn = await signup('storage-failure@example.com');
    vi.spyOn(app.get(AuthRedisStore), 'getSession').mockRejectedValue(
      new Error('REDIS_UNAVAILABLE'),
    );
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: loggedIn.body.tokens.accessToken,
        })
      ).status,
    ).toBe(503);
    expect((await request('/api/v1/hanbis?date=2026-12-12')).status).toBe(200);

    vi.restoreAllMocks();
    vi.spyOn(app.get(UsersRepository), 'findById').mockRejectedValue(
      new Error('DATABASE_UNAVAILABLE'),
    );
    expect(
      (
        await request(`/api/v1/users/${loggedIn.body.user.id}`, 'GET', undefined, {
          token: loggedIn.body.tokens.accessToken,
        })
      ).status,
    ).toBe(503);
  });

  it('모든 환경에서 이메일 소유권 확인 전 계정은 로그인·갱신·보호 API를 거부한다', async () => {
    const email = 'unverified@example.com';
    const passwordHash = await app.get(AuthPasswordService).hash('테스트Password!123');
    const inserted = await pool.query(
      `INSERT INTO users (email, nickname, password_hash)
       VALUES ($1, $2, $3) RETURNING id`,
      [email, '미확인 계정', passwordHash],
    );
    const userId = inserted.rows[0].id.toString();
    const tokenService = app.get(AuthTokenService);
    const sessionId = tokenService.newSessionId();
    const refreshJti = tokenService.newTokenId();
    const now = Date.now();
    const expiresAt = Math.floor((now + 7 * 24 * 60 * 60_000) / 1000) * 1000;
    await app.get(AuthRedisStore).createSession(authSessionKey(sessionId), {
      userId, securityStamp: 0, refreshJti, expiresAt,
    });
    const access = await tokenService.signAccess({
      identity: { id: BigInt(userId), securityStamp: 0 },
      sessionId,
      jti: tokenService.newTokenId(),
      now,
    });
    const refresh = await tokenService.signRefresh({
      identity: { id: BigInt(userId), securityStamp: 0 },
      sessionId,
      jti: refreshJti,
      expiresAt,
      now,
    });

    const signupRequest = await request('/api/v1/auth/signup/send-email-verification', 'POST', { email });
    const testLogin = await login(email);
    const productionLogin = await request('/api/v1/auth/login', 'POST', {
      email,
      password: '테스트Password!123',
    }, { target: replicaBase });
    const testProfile = await request(`/api/v1/users/${userId}`, 'GET', undefined, { token: access.token });
    const productionProfile = await request(`/api/v1/users/${userId}`, 'GET', undefined, { token: access.token, target: replicaBase });
    const testRefresh = await request('/api/v1/auth/refresh', 'POST', { refreshToken: refresh.token });
    const productionRefresh = await request('/api/v1/auth/refresh', 'POST', { refreshToken: refresh.token }, { target: replicaBase });

    expect(signupRequest.status).toBe(200);
    expect(emailSender.sendCode).not.toHaveBeenCalled();
    expect(testLogin.status).toBe(401);
    expect(productionLogin.status).toBe(401);
    expect(testProfile.status).toBe(401);
    expect(productionProfile.status).toBe(401);
    expect(testRefresh.status).toBe(401);
    expect(productionRefresh.status).toBe(401);
    expect((await pool.query('SELECT email_verified_at FROM users WHERE id = $1', [userId])).rows[0].email_verified_at).toBeNull();
  });

});
