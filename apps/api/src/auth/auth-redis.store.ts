import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

@Injectable()
export class AuthRedisStore implements OnModuleDestroy {
  private readonly scripts = {
    incrementLimit: readFileSync(resolve(import.meta.dirname, 'lua/increment-limit.lua'), 'utf8'),
    verifyChallenge: readFileSync(resolve(import.meta.dirname, 'lua/verify-challenge.lua'), 'utf8'),
    consumeGrant: readFileSync(resolve(import.meta.dirname, 'lua/consume-grant.lua'), 'utf8'),
    rotateSession: readFileSync(resolve(import.meta.dirname, 'lua/rotate-session.lua'), 'utf8'),
  };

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
    // ./lua/increment-limit.lua
    const count = Number(await this.eval(this.scripts.incrementLimit, key, [String(ttlSeconds)]));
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
    // ./lua/verify-challenge.lua
    const result = await this.eval(this.scripts.verifyChallenge, key, [digest]);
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
    // ./lua/consume-grant.lua
    const raw = await this.eval(this.scripts.consumeGrant, key, [purpose]);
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
    // ./lua/rotate-session.lua
    const result = Number(await this.eval(this.scripts.rotateSession, key, [currentJti, nextJti]));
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
