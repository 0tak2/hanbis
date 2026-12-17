'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { authApi, ApiResponseError } from './auth-api';
import { getAuthSessionHydratedSnapshot, getAuthSessionSnapshot, getTokenFamily, hydrateAuthSession, isSameTokenFamily, readLatestTokenPair, subscribeAuthSession } from './auth-session';
import { queryKeys } from './query-keys';

export function useAuthSession() {
  const pair = useSyncExternalStore(subscribeAuthSession, getAuthSessionSnapshot, () => null);
  const ready = useSyncExternalStore(subscribeAuthSession, getAuthSessionHydratedSnapshot, () => false);
  useEffect(() => { hydrateAuthSession(); }, []);
  return { pair, ready };
}

export function useCurrentUser() {
  const { pair } = useAuthSession();
  const family = getTokenFamily(pair);
  const userId = family?.userId ?? 'unknown';
  const sessionId = family?.sessionId ?? 'unknown';
  const hasToken = Boolean(pair);
  return useQuery({
    queryKey: queryKeys.private.me(userId, sessionId),
    queryFn: async ({ signal }) => {
      const family = getTokenFamily(pair);
      const user = await authApi.me(signal, pair ?? undefined);
      if (!isSameTokenFamily(pair, readLatestTokenPair()) || family?.userId !== user.id) {
        throw new ApiResponseError(409, '로그인 상태가 바뀌었습니다. 다시 시도해 주세요.');
      }
      return user;
    },
    enabled: hasToken,
    retry: (failureCount, error) => (!(error instanceof ApiResponseError) || error.status >= 500) && failureCount < 2,
  });
}
