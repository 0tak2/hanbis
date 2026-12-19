import type { ApiError, AuthResult, AuthTokenPair } from '@hanbis/contracts/auth';
import type { UserProfile } from '@hanbis/contracts/user';
import type { HanbiLikePage } from '@hanbis/contracts/hanbi';
import { browserApiUrl } from './browser-api';
import { clearTokenPair, getTokenFamily, getTokenPair, isSameTokenFamily, readLatestTokenPair, replaceTokenPairIfCurrent } from './auth-session';

export class ApiResponseError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiResponseError';
  }
}

export function authErrorMessage(error: unknown) {
  return error instanceof ApiResponseError && error.message
    ? error.message
    : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

type JsonRequest = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; signal?: AbortSignal; expectedPair?: AuthTokenPair };
type RefreshOutcome = { pair: AuthTokenPair } | { unauthenticated: true } | { identityChanged: true };

const refreshInFlight = new Map<string, Promise<RefreshOutcome>>();

function errorMessage(value: unknown, fallback: string) {
  if (!value || typeof value !== 'object' || !('message' in value)) return fallback;
  const message = (value as ApiError).message;
  return Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : fallback;
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type') ?? '';
  const payload: unknown = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) throw new ApiResponseError(response.status, errorMessage(payload, '요청을 처리하지 못했습니다.'));
  return payload as T;
}

function refreshPair(current: AuthTokenPair): Promise<RefreshOutcome> {
  const active = refreshInFlight.get(current.refreshToken);
  if (active) return active;

  const task = (async () => {
    const lock = async () => {
      const latest = readLatestTokenPair();
      if (!latest) return { unauthenticated: true } as const;
      if (latest.refreshToken !== current.refreshToken) return isSameTokenFamily(current, latest)
        ? { pair: latest } as const
        : { identityChanged: true } as const;
      const response = await fetch(browserApiUrl('/api/v1/auth/refresh'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: latest.refreshToken }),
        cache: 'no-store',
      });
      if (response.status === 400 || response.status === 401) {
        await clearTokenPair(latest);
        const afterFailure = readLatestTokenPair();
        if (afterFailure && isSameTokenFamily(latest, afterFailure)
          && (afterFailure.accessToken !== latest.accessToken || afterFailure.refreshToken !== latest.refreshToken)) return { pair: afterFailure } as const;
        return afterFailure ? { identityChanged: true } as const : { unauthenticated: true } as const;
      }
      const next = await parseResponse<AuthTokenPair>(response);
      if (!isSameTokenFamily(latest, next)) {
        await clearTokenPair(latest);
        throw new ApiResponseError(502, '로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.');
      }
      return replaceTokenPairIfCurrent(latest, next);
    };

    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request('hanbis-auth-refresh', lock);
    }
    return lock();
  })();

  refreshInFlight.set(current.refreshToken, task);
  void task.then(
    () => refreshInFlight.delete(current.refreshToken),
    () => refreshInFlight.delete(current.refreshToken),
  );
  return task;
}

async function send<T>(path: string, pair: AuthTokenPair | null, request: JsonRequest, retry: boolean): Promise<T> {
  if (request.expectedPair && (!pair || !isSameTokenFamily(request.expectedPair, pair))) {
    throw new ApiResponseError(409, '로그인 상태가 바뀌었습니다. 다시 시도해 주세요.');
  }
  const headers = new Headers();
  if (request.body !== undefined) headers.set('content-type', 'application/json');
  if (pair) headers.set('authorization', `Bearer ${pair.accessToken}`);
  const response = await fetch(browserApiUrl(path), {
    method: request.method ?? 'GET',
    headers,
    body: request.body === undefined ? undefined : JSON.stringify(request.body),
    cache: 'no-store',
    signal: request.signal,
  });

  if (response.status === 401 && retry && pair) {
    const latest = readLatestTokenPair();
    if (latest && latest.accessToken !== pair.accessToken) {
      if (!isSameTokenFamily(pair, latest)) throw new ApiResponseError(409, '로그인 상태가 바뀌었습니다. 다시 시도해 주세요.');
      return send(path, latest, request, false);
    }
    const outcome = await refreshPair(pair);
    if ('identityChanged' in outcome) throw new ApiResponseError(409, '로그인 상태가 바뀌었습니다. 다시 시도해 주세요.');
    if (!('pair' in outcome)) throw new ApiResponseError(401, '로그인이 필요합니다.');
    return send(path, outcome.pair, request, false);
  }
  if (response.status === 401 && pair) await clearTokenPair(pair);
  return parseResponse<T>(response);
}

export function publicRequest<T>(path: string, request: JsonRequest) {
  return send<T>(path, null, request, false);
}

export function authenticatedRequest<T>(path: string, request: JsonRequest = {}) {
  return send<T>(path, getTokenPair(), request, true);
}

function authenticatedUserRequest<T>(suffix: '' | '/password' | `/likes/hanbis?${string}` | `/likes/hanbis/${string}`, request: JsonRequest = {}) {
  const pair = request.expectedPair ?? getTokenPair();
  if (!pair) return Promise.reject(new ApiResponseError(401, '로그인이 필요합니다.'));
  const family = getTokenFamily(pair);
  if (!family) return Promise.reject(new ApiResponseError(401, '로그인이 필요합니다.'));
  const path = `/api/v1/users/${encodeURIComponent(family.userId)}${suffix}`;
  return authenticatedRequest<T>(path, { ...request, expectedPair: pair });
}

export const authApi = {
  login: (body: { email: string; password: string }) => publicRequest<AuthResult>('/api/v1/auth/login', { method: 'POST', body }),
  requestSignupCode: (body: { email: string }) => publicRequest<{ message: string }>('/api/v1/auth/signup/send-email-verification', { method: 'POST', body }),
  verifySignupCode: (body: { email: string; code: string }) => publicRequest<{ verificationToken: string }>('/api/v1/auth/signup/verify-email-code', { method: 'POST', body }),
  completeSignup: (body: { verificationToken: string; nickname: string; password: string }) => publicRequest<AuthResult>('/api/v1/auth/signup/complete', { method: 'POST', body }),
  requestPasswordResetCode: (body: { email: string }) => publicRequest<{ message: string }>('/api/v1/auth/password-reset/send-email-verification', { method: 'POST', body }),
  verifyPasswordResetCode: (body: { email: string; code: string }) => publicRequest<{ verificationToken: string }>('/api/v1/auth/password-reset/verify-email-code', { method: 'POST', body }),
  completePasswordReset: (body: { verificationToken: string; newPassword: string }) => publicRequest<void>('/api/v1/auth/password-reset/complete', { method: 'POST', body }),
  requestRecoveryCode: (body: { email: string }) => publicRequest<{ message: string }>('/api/v1/auth/recovery/send-email-verification', { method: 'POST', body }),
  verifyRecoveryCode: (body: { email: string; code: string }) => publicRequest<{ verificationToken: string }>('/api/v1/auth/recovery/verify-email-code', { method: 'POST', body }),
  completeRecovery: (body: { verificationToken: string; newPassword: string }) => publicRequest<AuthResult>('/api/v1/auth/recovery/complete', { method: 'POST', body }),
  logoutCaptured: async (accessToken: string) => {
    try {
      await fetch(browserApiUrl('/api/v1/auth/logout'), {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
    } catch {
      return;
    }
  },
  me: (signal?: AbortSignal, expectedPair?: AuthTokenPair) => authenticatedUserRequest<UserProfile>('', { signal, expectedPair }),
  updateNickname: (body: { nickname: string }, expectedPair?: AuthTokenPair) => authenticatedUserRequest<UserProfile>('', { method: 'PATCH', body, expectedPair }),
  changePassword: (body: { currentPassword: string; newPassword: string }, expectedPair?: AuthTokenPair) => authenticatedUserRequest<void>('/password', { method: 'POST', body, expectedPair }),
  withdraw: (body: { currentPassword: string }, expectedPair?: AuthTokenPair) => authenticatedUserRequest<void>('', { method: 'DELETE', body, expectedPair }),
  hanbiLikes: ({ limit, cursor, signal, expectedPair }: { limit: number; cursor?: string | null; signal: AbortSignal; expectedPair: AuthTokenPair }) => {
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor) query.set('cursor', cursor);
    return authenticatedUserRequest<HanbiLikePage>(`/likes/hanbis?${query}`, { signal, expectedPair });
  },
  setHanbiLike: ({ hanbiId, isLiked, expectedPair }: { hanbiId: string; isLiked: boolean; expectedPair: AuthTokenPair }) =>
    authenticatedUserRequest<void>(`/likes/hanbis/${encodeURIComponent(hanbiId)}`, { method: isLiked ? 'POST' : 'DELETE', expectedPair }),
};
