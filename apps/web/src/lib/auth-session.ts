import type { AuthTokenPair } from '@hanbis/contracts/auth';

export const AUTH_STORAGE_KEY = 'hanbis.auth.v1';

let currentPair: AuthTokenPair | null = null;
let hydrated = false;
const listeners = new Set<() => void>();
const WRITE_LOCK = 'hanbis-auth-session-write';

export type TokenFamily = { userId: string; sessionId: string };

function tokenFamily(token: string): TokenFamily | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => !part)) return null;
    const payload = parts[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(window.atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))) as { sub?: unknown; sid?: unknown };
    if (typeof claims.sub !== 'string' || !/^[1-9]\d{0,18}$/.test(claims.sub)
      || typeof claims.sid !== 'string' || !claims.sid.trim() || claims.sid.length > 256) return null;
    return { userId: claims.sub, sessionId: claims.sid };
  } catch {
    return null;
  }
}

export function getTokenFamily(pair: AuthTokenPair | null | undefined) {
  if (!pair || typeof window === 'undefined') return null;
  return tokenFamily(pair.accessToken);
}

export function isSameTokenFamily(left: AuthTokenPair | null | undefined, right: AuthTokenPair | null | undefined) {
  const a = getTokenFamily(left);
  const b = getTokenFamily(right);
  return Boolean(a && b && a.userId === b.userId && a.sessionId === b.sessionId);
}

function isTokenPair(value: unknown): value is AuthTokenPair {
  if (!value || typeof value !== 'object') return false;
  const pair = value as Partial<AuthTokenPair>;
  const accessFamily = typeof pair.accessToken === 'string' ? tokenFamily(pair.accessToken) : null;
  const refreshFamily = typeof pair.refreshToken === 'string' ? tokenFamily(pair.refreshToken) : null;
  return Boolean(accessFamily && refreshFamily && accessFamily.userId === refreshFamily.userId && accessFamily.sessionId === refreshFamily.sessionId)
    && typeof pair.accessToken === 'string'
    && typeof pair.refreshToken === 'string'
    && typeof pair.accessTokenExpiresAt === 'string'
    && Number.isFinite(Date.parse(pair.accessTokenExpiresAt))
    && typeof pair.refreshTokenExpiresAt === 'string'
    && Number.isFinite(Date.parse(pair.refreshTokenExpiresAt));
}

function notify() {
  for (const listener of listeners) listener();
}

function readStoredEntry() {
  if (typeof window === 'undefined') return { raw: null, pair: null, invalid: false };
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  } catch {
    return { raw: null, pair: null, invalid: false };
  }
  if (raw === null) return { raw, pair: null, invalid: false };
  try {
    const value: unknown = JSON.parse(raw);
    return isTokenPair(value)
      ? { raw, pair: value, invalid: false }
      : { raw, pair: null, invalid: true };
  } catch {
    return { raw, pair: null, invalid: true };
  }
}

function readStoredPair() {
  return readStoredEntry().pair;
}

function setCurrentPair(pair: AuthTokenPair | null) {
  if (hydrated && currentPair?.accessToken === pair?.accessToken
    && currentPair?.refreshToken === pair?.refreshToken
    && currentPair?.accessTokenExpiresAt === pair?.accessTokenExpiresAt
    && currentPair?.refreshTokenExpiresAt === pair?.refreshTokenExpiresAt) return;
  currentPair = pair;
  hydrated = true;
  notify();
}

export function subscribeAuthSession(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAuthSessionSnapshot() {
  return hydrated ? currentPair : null;
}

export function getAuthSessionHydratedSnapshot() {
  return hydrated;
}

async function hydrateAuthSession() {
  if (typeof window === 'undefined' || hydrated) return;
  const entry = readStoredEntry();
  setCurrentPair(entry.pair);
  if (entry.invalid) await repairMalformedPair(entry.raw);
}

export function getTokenPair() {
  if (typeof window === 'undefined') return null;
  return hydrated ? currentPair : readStoredPair();
}

function withSessionWriteLock<T>(operation: () => T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(WRITE_LOCK, operation);
  return Promise.resolve(operation());
}

function removeMalformedPairIfUnchanged(raw: string) {
  try {
    if (window.localStorage.getItem(AUTH_STORAGE_KEY) !== raw) return false;
    const entry = readStoredEntry();
    if (entry.raw !== raw || !entry.invalid) return false;
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    setCurrentPair(null);
    return true;
  } catch {
    return false;
  }
}

function repairMalformedPair(raw: string | null) {
  if (!raw) return Promise.resolve(false);
  return withSessionWriteLock(() => removeMalformedPairIfUnchanged(raw));
}

export function readLatestTokenPair() {
  if (typeof window === 'undefined') return null;
  const entry = readStoredEntry();
  const next = entry.pair;
  setCurrentPair(next);
  if (entry.invalid) void repairMalformedPair(entry.raw);
  return currentPair;
}

export async function saveTokenPair(pair: AuthTokenPair) {
  if (typeof window === 'undefined') return;
  if (!isTokenPair(pair)) throw new Error('인증 응답을 확인할 수 없습니다. 다시 로그인해 주세요.');
  await withSessionWriteLock(() => {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(pair));
    setCurrentPair(pair);
  });
}

export async function replaceTokenPairIfCurrent(expected: AuthTokenPair, next: AuthTokenPair) {
  if (typeof window === 'undefined') return { unauthenticated: true as const };
  if (!isTokenPair(next) || !isSameTokenFamily(expected, next)) throw new Error('인증 갱신 응답을 확인할 수 없습니다.');
  return withSessionWriteLock(() => {
    const entry = readStoredEntry();
    const stored = entry.pair;
    if (entry.invalid && entry.raw) removeMalformedPairIfUnchanged(entry.raw);
    if (!stored) {
      setCurrentPair(null);
      return { unauthenticated: true as const };
    }
    if (!isSameTokenFamily(expected, stored)) {
      setCurrentPair(stored);
      return { identityChanged: true as const };
    }
    if (stored.accessToken !== expected.accessToken || stored.refreshToken !== expected.refreshToken) {
      setCurrentPair(stored);
      return { pair: stored } as const;
    }
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
    setCurrentPair(next);
    return { pair: next } as const;
  });
}

export async function clearTokenPair(expected?: AuthTokenPair) {
  if (typeof window === 'undefined') return false;
  return withSessionWriteLock(() => {
    const entry = readStoredEntry();
    const stored = entry.pair;
    if (entry.invalid && entry.raw) removeMalformedPairIfUnchanged(entry.raw);
    if (expected && (!stored || stored.refreshToken !== expected.refreshToken || stored.accessToken !== expected.accessToken)) {
      setCurrentPair(stored);
      return false;
    }
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    setCurrentPair(null);
    return true;
  });
}

export async function clearTokenFamily(expected: AuthTokenPair) {
  if (typeof window === 'undefined') return false;
  return withSessionWriteLock(() => {
    const entry = readStoredEntry();
    const stored = entry.pair;
    if (entry.invalid && entry.raw) removeMalformedPairIfUnchanged(entry.raw);
    if (!stored || !isSameTokenFamily(expected, stored)) {
      setCurrentPair(stored);
      return false;
    }
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    setCurrentPair(null);
    return true;
  });
}

export function syncAuthSessionFromStorage() {
  const entry = readStoredEntry();
  const next = entry.pair;
  setCurrentPair(next);
  if (entry.invalid) void repairMalformedPair(entry.raw);
}

if (typeof window !== 'undefined') {
  void hydrateAuthSession();
  window.addEventListener('storage', (event) => {
    if (event.key === AUTH_STORAGE_KEY || event.key === null) syncAuthSessionFromStorage();
  });
}
