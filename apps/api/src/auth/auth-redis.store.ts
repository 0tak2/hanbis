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
if challenge.attempts >= 5 then redis.call('DEL', KEYS[1]); return -2 end
if challenge.digest ~= ARGV[1] then
  challenge.attempts = challenge.attempts + 1
  redis.call('SET', KEYS[1], cjson.encode(challenge), 'KEEPTTL')
  return 0
end
redis.call('DEL', KEYS[1])
return raw
`;

const consumeGrantScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return false end
local grant = cjson.decode(raw)
if grant.purpose ~= ARGV[1] then return false end
redis.call('DEL', KEYS[1])
return raw
`;

const rotateSessionScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local session = cjson.decode(raw)
if session.refreshJti ~= ARGV[1] then
  redis.call('DEL', KEYS[1])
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
    const count = Number(await this.eval(incrementLimitScript, key, [String(ttlSeconds)]));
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
    const result = await this.call(() => this.client.set(key, JSON.stringify({ digest, ...binding, attempts: 0 }), { EX: ttlSeconds }));
    return result === 'OK';
  }

  async verifyChallenge({ key, grantKey, digest, grant, ttlSeconds }: {
    key: string;
    grantKey: string;
    digest: string;
    grant: VerificationGrant;
    ttlSeconds: number;
  }): Promise<'verified' | 'invalid' | 'expired' | 'locked'> {
    const result = await this.eval(challengeVerificationScript, key, [digest]);
    if (typeof result === 'string') {
      const { userId, securityStamp } = JSON.parse(result) as ChallengeBinding;
      const stored = await this.call(() => this.client.set(grantKey, JSON.stringify({ ...grant, userId, securityStamp }), {
        EX: ttlSeconds,
        NX: true,
      }));
      if (stored !== 'OK') {
        throw new Error('GRANT_EXISTS');
      }
      return 'verified';
    }
    if (result === -1) {
      return 'expired';
    }
    if (result === -2) {
      return 'locked';
    }
    return 'invalid';
  }

  async consumeGrant(key: string, purpose: AuthPurpose): Promise<VerificationGrant | null> {
    const raw = await this.eval(consumeGrantScript, key, [purpose]);
    return typeof raw === 'string' ? JSON.parse(raw) as VerificationGrant : null;
  }

  async createSession(key: string, session: AuthSession): Promise<void> {
    const result = await this.call(() => this.client.set(key, JSON.stringify(session), {
      PXAT: session.expiresAt,
      NX: true,
    }));
    if (result !== 'OK') {
      throw new Error('SESSION_EXISTS');
    }
  }

  async getSession(key: string): Promise<AuthSession | null> {
    const raw = await this.call(() => this.client.get(key));
    return raw ? JSON.parse(raw) as AuthSession : null;
  }

  async rotateSession(key: string, currentJti: string, nextJti: string): Promise<'rotated' | 'missing' | 'replayed'> {
    const result = Number(await this.eval(rotateSessionScript, key, [currentJti, nextJti]));
    return result === 1 ? 'rotated' : result === -1 ? 'replayed' : 'missing';
  }

  async deleteSession(key: string): Promise<void> {
    await this.call(() => this.client.unlink(key));
  }

  private async eval(script: string, key: string, args: string[]) {
    return this.call(() => this.client.eval(script, { keys: [key], arguments: args }));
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
