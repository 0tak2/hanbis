import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, jwtVerify } from 'jose';
import type { Configuration } from '../config.js';

export interface AuthIdentity {
  id: bigint;
  securityStamp: number;
}

export interface AuthTokenClaims {
  userId: string;
  securityStamp: number;
  sessionId: string;
  jti: string;
  expiresAt: number;
}

@Injectable()
export class AuthTokenService {
  private readonly accessSecret: Uint8Array;

  private readonly refreshSecret: Uint8Array;

  private readonly issuer: string;

  private readonly audience: string;

  constructor(config: ConfigService<Configuration, true>) {
    const encoder = new TextEncoder();
    this.accessSecret = encoder.encode(config.get('AUTH_ACCESS_TOKEN_SECRET', { infer: true }));
    this.refreshSecret = encoder.encode(config.get('AUTH_REFRESH_TOKEN_SECRET', { infer: true }));
    this.issuer = config.get('AUTH_ISSUER', { infer: true });
    this.audience = config.get('AUTH_AUDIENCE', { infer: true });
  }

  newSessionId(): string {
    return randomBytes(32).toString('base64url');
  }

  newTokenId(): string {
    return randomBytes(32).toString('base64url');
  }

  async signAccess({ identity, sessionId, jti, now }: {
    identity: AuthIdentity;
    sessionId: string;
    jti: string;
    now: number;
  }) {
    const expiresAt = now + 5 * 60_000;
    const token = await this.sign({
      identity,
      sessionId,
      jti,
      type: 'access',
      expiresAt,
      secret: this.accessSecret,
      now,
    });
    return { token, expiresAt };
  }

  async signRefresh({ identity, sessionId, jti, expiresAt, now }: {
    identity: AuthIdentity;
    sessionId: string;
    jti: string;
    expiresAt: number;
    now: number;
  }) {
    const token = await this.sign({
      identity,
      sessionId,
      jti,
      type: 'refresh',
      expiresAt,
      secret: this.refreshSecret,
      now,
    });
    return { token, expiresAt };
  }

  async verifyAccess(token: string): Promise<AuthTokenClaims> {
    return this.verify(token, this.accessSecret, 'access');
  }

  async verifyRefresh(token: string): Promise<AuthTokenClaims> {
    return this.verify(token, this.refreshSecret, 'refresh');
  }

  private async sign({ identity, sessionId, jti, type, expiresAt, secret, now }: {
    identity: AuthIdentity;
    sessionId: string;
    jti: string;
    type: 'access' | 'refresh';
    expiresAt: number;
    secret: Uint8Array;
    now: number;
  }) {
    return new SignJWT({ type, sid: sessionId, stamp: identity.securityStamp })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setSubject(identity.id.toString())
      .setJti(jti)
      .setIssuedAt(Math.floor(now / 1000))
      .setExpirationTime(Math.floor(expiresAt / 1000))
      .sign(secret);
  }

  private async verify(token: string, secret: Uint8Array, expectedType: 'access' | 'refresh'): Promise<AuthTokenClaims> {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ['HS256'], issuer: this.issuer, audience: this.audience,
    });
    const userId = payload.sub;
    const sessionId = payload.sid;
    const securityStamp = payload.stamp;
    const maxUserId = 9_223_372_036_854_775_807n;
    let parsedUserId = 0n;
    if (typeof userId === 'string' && /^\d+$/.test(userId)) {
      parsedUserId = BigInt(userId);
    }
    const now = Math.floor(Date.now() / 1000);
    const maxLifetime = expectedType === 'access' ? 5 * 60 : 7 * 24 * 60 * 60;
    if (payload.type !== expectedType || parsedUserId < 1n || parsedUserId > maxUserId || typeof sessionId !== 'string' || !sessionId
      || typeof securityStamp !== 'number' || !Number.isSafeInteger(securityStamp) || securityStamp < 0
      || typeof payload.jti !== 'string' || !payload.jti || typeof payload.iat !== 'number' || typeof payload.exp !== 'number'
      || payload.iat > now + 60 || payload.exp <= payload.iat || payload.exp - payload.iat > maxLifetime) {
      throw new Error('INVALID_TOKEN_CLAIMS');
    }
    return {
      userId: userId!,
      securityStamp,
      sessionId,
      jti: payload.jti,
      expiresAt: payload.exp * 1000,
    };
  }
}
