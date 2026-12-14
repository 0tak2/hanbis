import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import type { Configuration } from '../config.js';

export interface AuthSession {
  userId: string;
  securityStamp: number;
  refreshJti: string;
  expiresAt: number;
}

export function authSessionKey(sessionId: string): string {
  return `auth:session:${sessionId}`;
}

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

  async onModuleDestroy() {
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
    const result = Number(await this.eval(rotateSessionScript, [key], [currentJti, nextJti]));
    return result === 1 ? 'rotated' : result === -1 ? 'replayed' : 'missing';
  }

  async deleteSession(key: string): Promise<void> {
    await this.call(() => this.client.unlink(key));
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
