import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import type { Configuration } from '../config.js';

export type AuthPurpose = 'signup' | 'password-reset' | 'recovery';

export interface ChallengeBinding {
  userId: string | null;
  securityStamp: number | null;
}

export interface VerificationGrant extends ChallengeBinding {
  purpose: AuthPurpose;
  email: string;
}

export interface AuthSession {
  userId: string;
  securityStamp: number;
  refreshJti: string;
  expiresAt: number;
}

export function authSessionKey(sessionId: string): string {
  return `auth:session:${sessionId}`;
}

const challengeVerificationScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end
local challenge = cjson.decode(raw)
if challenge.userId and challenge.userId ~= cjson.null then
  local invalidated = redis.call('GET', 'auth:user:' .. challenge.userId .. ':invalidated-through-stamp')
  if invalidated and challenge.securityStamp <= tonumber(invalidated) then return -3 end
end
if challenge.attempts >= 5 then redis.call('DEL', KEYS[1]); return -2 end
if challenge.digest ~= ARGV[1] then
  challenge.attempts = challenge.attempts + 1
  redis.call('SET', KEYS[1], cjson.encode(challenge), 'KEEPTTL')
  return 0
end
redis.call('DEL', KEYS[1])
local grant = cjson.decode(ARGV[2])
grant.userId = challenge.userId
grant.securityStamp = challenge.securityStamp
redis.call('SET', KEYS[2], cjson.encode(grant), 'EX', ARGV[3], 'NX')
if challenge.userId and challenge.userId ~= cjson.null then
  local challengeIndex = 'auth:user:' .. challenge.userId .. ':challenges'
  local grantIndex = 'auth:user:' .. challenge.userId .. ':grants'
  redis.call('SREM', challengeIndex, KEYS[1])
  redis.call('SADD', grantIndex, KEYS[2])
  redis.call('EXPIRE', grantIndex, ARGV[3])
end
return 1
`;

const consumeGrantScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return false end
local grant = cjson.decode(raw)
if grant.purpose ~= ARGV[1] then return false end
if grant.userId and grant.userId ~= cjson.null then
  local invalidated = redis.call('GET', 'auth:user:' .. grant.userId .. ':invalidated-through-stamp')
  if invalidated and grant.securityStamp <= tonumber(invalidated) then
    redis.call('DEL', KEYS[1])
    redis.call('SREM', 'auth:user:' .. grant.userId .. ':grants', KEYS[1])
    return false
  end
end
redis.call('DEL', KEYS[1])
if grant.userId and grant.userId ~= cjson.null then redis.call('SREM', 'auth:user:' .. grant.userId .. ':grants', KEYS[1]) end
return raw
`;

const createChallengeScript = `
local challenge = cjson.decode(ARGV[1])
if challenge.userId and challenge.userId ~= cjson.null then
  local invalidated = redis.call('GET', KEYS[3])
  if invalidated and challenge.securityStamp <= tonumber(invalidated) then return 0 end
end
local previousRaw = redis.call('GET', KEYS[1])
if previousRaw then
  local previous = cjson.decode(previousRaw)
  if previous.userId and previous.userId ~= cjson.null and previous.userId ~= challenge.userId then
    redis.call('SREM', 'auth:user:' .. previous.userId .. ':challenges', KEYS[1])
  end
end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
if challenge.userId and challenge.userId ~= cjson.null then
  redis.call('SADD', KEYS[2], KEYS[1])
  redis.call('EXPIRE', KEYS[2], ARGV[2])
end
return 1
`;

const createSessionScript = `
local session = cjson.decode(ARGV[1])
local invalidated = redis.call('GET', KEYS[3])
if invalidated and session.securityStamp <= tonumber(invalidated) then return -1 end
local existing = redis.call('SET', KEYS[1], ARGV[1], 'PXAT', ARGV[2], 'NX')
if not existing then return 0 end
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[3])
redis.call('ZADD', KEYS[2], ARGV[2], ARGV[4])
redis.call('PEXPIREAT', KEYS[2], ARGV[2])
return 1
`;

const recordInvalidatedStampScript = `
local current = redis.call('GET', KEYS[1])
if not current or tonumber(current) < tonumber(ARGV[1]) then
  redis.call('SET', KEYS[1], ARGV[1], 'EX', 691200)
end
return 1
`;

const removeEmptySortedIndexScript = `
if redis.call('ZCARD', KEYS[1]) == 0 then redis.call('UNLINK', KEYS[1]); return 1 end
return 0
`;

const removeEmptySetIndexScript = `
if redis.call('SCARD', KEYS[1]) == 0 then redis.call('UNLINK', KEYS[1]); return 1 end
return 0
`;

const removeSessionIfOlderScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then redis.call('ZREM', KEYS[2], ARGV[1]); return 0 end
local session = cjson.decode(raw)
if session.userId == ARGV[2] and session.securityStamp <= tonumber(ARGV[3]) then
  redis.call('UNLINK', KEYS[1])
  redis.call('ZREM', KEYS[2], ARGV[1])
  return 1
end
return 0
`;

const removeIndexedKeyIfOlderScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then redis.call('SREM', KEYS[2], KEYS[1]); return 0 end
local value = cjson.decode(raw)
if value.userId == ARGV[1] and value.securityStamp and value.securityStamp ~= cjson.null and value.securityStamp <= tonumber(ARGV[2]) then
  redis.call('UNLINK', KEYS[1])
  redis.call('SREM', KEYS[2], KEYS[1])
  return 1
end
return 0
`;

const rotateSessionScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local session = cjson.decode(raw)
if session.refreshJti ~= ARGV[1] then
  redis.call('DEL', KEYS[1])
  local sessionId = string.sub(KEYS[1], string.len('auth:session:') + 1)
  redis.call('ZREM', 'auth:user:' .. session.userId .. ':sessions', sessionId)
  return -1
end
session.refreshJti = ARGV[2]
redis.call('SET', KEYS[1], cjson.encode(session), 'PXAT', session.expiresAt)
return 1
`;

const incrementLimitScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

@Injectable()
export class AuthRedisStore implements OnModuleDestroy {
  private readonly client;

  private connecting: Promise<void> | null = null;

  constructor(config: ConfigService<Configuration, true>) {
    this.client = createClient({
      url: config.get('REDIS_URL', { infer: true }),
      socket: { connectTimeout: 1000, reconnectStrategy: false },
    });
    this.client.on('error', () => undefined);
  }

  onModuleDestroy() {
    if (this.client.isOpen) {
      this.client.destroy();
    }
  }

  async incrementLimit(key: string, ttlSeconds: number, limit: number): Promise<void> {
    const count = Number(await this.eval(incrementLimitScript, [key], [String(ttlSeconds)]));
    if (count > limit) {
      throw new Error('RATE_LIMIT');
    }
  }

  async claimCooldown(key: string, ttlSeconds: number): Promise<boolean> {
    const result = await this.call(() => this.client.set(key, '1', { EX: ttlSeconds, NX: true }));
    return result === 'OK';
  }

  async createChallenge({ key, digest, binding, ttlSeconds }: {
    key: string;
    digest: string;
    binding: ChallengeBinding;
    ttlSeconds: number;
  }): Promise<boolean> {
    const userId = binding.userId ?? 'anonymous';
    return Number(await this.eval(createChallengeScript, [key, `auth:user:${userId}:challenges`, `auth:user:${userId}:invalidated-through-stamp`], [JSON.stringify({ digest, ...binding, attempts: 0 }), String(ttlSeconds)])) === 1;
  }

  async verifyChallenge({ key, grantKey, digest, grant, ttlSeconds }: {
    key: string;
    grantKey: string;
    digest: string;
    grant: VerificationGrant;
    ttlSeconds: number;
  }): Promise<'verified' | 'invalid' | 'expired' | 'locked'> {
    const result = Number(await this.eval(challengeVerificationScript, [key, grantKey], [digest, JSON.stringify(grant), String(ttlSeconds)]));
    if (result === 1) {
      return 'verified';
    }
    if (result === -1) {
      return 'expired';
    }
    if (result === -2 || result === -3) {
      return 'locked';
    }
    return 'invalid';
  }

  async consumeGrant(key: string, purpose: AuthPurpose): Promise<VerificationGrant | null> {
    const raw = await this.eval(consumeGrantScript, [key], [purpose]);
    return typeof raw === 'string' ? JSON.parse(raw) as VerificationGrant : null;
  }

  async createSession(key: string, session: AuthSession): Promise<void> {
    const sessionId = key.slice('auth:session:'.length);
    const result = Number(await this.eval(createSessionScript, [key, `auth:user:${session.userId}:sessions`, `auth:user:${session.userId}:invalidated-through-stamp`], [JSON.stringify(session), String(session.expiresAt), String(Date.now()), sessionId]));
    if (result === -1) {
      throw new Error('SESSION_REVOKED');
    }
    if (result !== 1) {
      throw new Error('SESSION_EXISTS');
    }
  }

  async getSession(key: string): Promise<AuthSession | null> {
    const raw = await this.call(() => this.client.get(key));
    return raw ? JSON.parse(raw) as AuthSession : null;
  }

  async rotateSession(key: string, currentJti: string, nextJti: string): Promise<'rotated' | 'missing' | 'replayed'> {
    const result = Number(await this.eval(rotateSessionScript, [key], [currentJti, nextJti]));
    return result === 1 ? 'rotated' : result === -1 ? 'replayed' : 'missing';
  }

  async deleteSession(key: string): Promise<void> {
    const session = await this.getSession(key);
    if (!session) {
      return;
    }
    const sessionId = key.slice('auth:session:'.length);
    await this.call(() => this.client.unlink(key));
    await this.call(() => this.client.zRem(`auth:user:${session.userId}:sessions`, sessionId));
  }

  async invalidateUserState(userId: string, throughSecurityStamp: number): Promise<void> {
    const sessionIndex = `auth:user:${userId}:sessions`;
    const challengeIndex = `auth:user:${userId}:challenges`;
    const grantIndex = `auth:user:${userId}:grants`;
    const invalidationKey = `auth:user:${userId}:invalidated-through-stamp`;
    await this.eval(recordInvalidatedStampScript, [invalidationKey], [String(throughSecurityStamp)]);

    let cursor = '0';
    const sessionIds: string[] = [];
    do {
      const scan = await this.call(() => this.client.zScan(sessionIndex, cursor, { COUNT: 100 }));
      cursor = scan.cursor;
      sessionIds.push(...scan.members.map(({ value }) => value));
    } while (cursor !== '0');
    for (let offset = 0; offset < sessionIds.length; offset += 100) {
      const batch = sessionIds.slice(offset, offset + 100);
      await Promise.all(batch.map((sessionId) => this.eval(removeSessionIfOlderScript,
        [authSessionKey(sessionId), sessionIndex], [sessionId, userId, String(throughSecurityStamp)])));
    }
    await this.removeIndexedKeys(challengeIndex, userId, throughSecurityStamp);
    await this.removeIndexedKeys(grantIndex, userId, throughSecurityStamp);
    await Promise.all([
      this.eval(removeEmptySortedIndexScript, [sessionIndex], []),
      this.eval(removeEmptySetIndexScript, [challengeIndex], []),
      this.eval(removeEmptySetIndexScript, [grantIndex], []),
    ]);
  }

  private async removeIndexedKeys(index: string, userId: string, throughSecurityStamp: number) {
    const indexed = await this.call(() => this.client.sMembers(index));
    for (let offset = 0; offset < indexed.length; offset += 100) {
      const batch = indexed.slice(offset, offset + 100);
      await Promise.all(batch.map((key) => this.eval(removeIndexedKeyIfOlderScript,
        [key, index], [userId, String(throughSecurityStamp)])));
    }
  }

  private async eval(script: string, keys: string[], args: string[]) {
    return this.call(() => this.client.eval(script, { keys, arguments: args }));
  }

  private async call<T>(action: () => Promise<T>): Promise<T> {
    try {
      if (!this.client.isReady) {
        if (!this.connecting) {
          this.connecting = this.client.connect().then(() => undefined).finally(() => {
            this.connecting = null;
          });
        }
        await this.connecting;
      }
      return await action();
    } catch {
      throw new Error('REDIS_UNAVAILABLE');
    }
  }
}
