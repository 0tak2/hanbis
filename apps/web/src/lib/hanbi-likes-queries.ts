'use client';

import type { AuthTokenPair } from '@hanbis/contracts/auth';
import type { TodayResponse } from '@hanbis/contracts/hanbi';
import { useInfiniteQuery, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiResponseError, authApi, authenticatedRequest } from './auth-api';
import { useAuthSession } from './auth-queries';
import { getTokenFamily, isSameTokenFamily, readLatestTokenPair } from './auth-session';
import { queryKeys } from './query-keys';

type LikeChange = { hanbiId: string; isLiked: boolean; expectedPair: AuthTokenPair };

export async function fetchHanbiLikes({ limit, cursor, signal, pair }: { limit: number; cursor?: string | null; signal: AbortSignal; pair: AuthTokenPair | null }) {
  if (!pair) throw new ApiResponseError(401, '로그인이 필요합니다.');
  const page = await authApi.hanbiLikes({ limit, cursor, signal, expectedPair: pair });
  if (!isSameTokenFamily(pair, readLatestTokenPair())) throw new ApiResponseError(409, '로그인 상태가 바뀌었습니다. 다시 시도해 주세요.');
  return page;
}

export function useHanbiLikesList() {
  const { pair } = useAuthSession();
  const family = getTokenFamily(pair);
  return useInfiniteQuery({
    queryKey: [...queryKeys.private.hanbiLikes(family?.userId ?? 'unknown', family?.sessionId ?? 'unknown'), 'list'],
    queryFn: ({ pageParam, signal }) => fetchHanbiLikes({ limit: 20, cursor: pageParam, signal, pair }),
    initialPageParam: null as string | null,
    getNextPageParam: (last, _pages, _lastParam, pageParams) =>
      last.nextCursor && !pageParams.includes(last.nextCursor) ? last.nextCursor : undefined,
    enabled: Boolean(family),
    retry: false,
  });
}

export function useRecentHanbiLikes() {
  const { pair } = useAuthSession();
  const family = getTokenFamily(pair);
  return useQuery({
    queryKey: [...queryKeys.private.hanbiLikes(family?.userId ?? 'unknown', family?.sessionId ?? 'unknown'), 'recent'],
    queryFn: ({ signal }) => fetchHanbiLikes({ limit: 5, signal, pair }),
    enabled: Boolean(family),
    retry: false,
  });
}

export function usePersonalizedTodayMenus(date: string) {
  const { pair } = useAuthSession();
  const family = getTokenFamily(pair);
  return useQuery({
    queryKey: [...queryKeys.private.todayMenus(family?.userId ?? 'unknown', family?.sessionId ?? 'unknown'), date],
    queryFn: async ({ signal }) => {
      if (!pair) throw new ApiResponseError(401, '로그인이 필요합니다.');
      const today = await authenticatedRequest<TodayResponse>('/api/v1/hanbis', { signal, expectedPair: pair });
      if (!isSameTokenFamily(pair, readLatestTokenPair())) throw new ApiResponseError(409, '로그인 상태가 바뀌었습니다. 다시 시도해 주세요.');
      return today;
    },
    enabled: Boolean(family),
    retry: false,
  });
}

export function useHanbiLikeActions() {
  const { pair } = useAuthSession();
  const family = getTokenFamily(pair);
  const queryClient = useQueryClient();
  const likesKey = queryKeys.private.hanbiLikes(family?.userId ?? 'unknown', family?.sessionId ?? 'unknown');
  const mutationKey = [...likesKey, 'mutation'];
  const mutation = useMutation({
    mutationKey,
    mutationFn: (input: LikeChange) => authApi.setHanbiLike(input),
    onSuccess: async (_data, { hanbiId, isLiked, expectedPair }) => {
      const current = getTokenFamily(expectedPair);
      if (!current || !isSameTokenFamily(expectedPair, readLatestTokenPair())) return;
      const todayKey = queryKeys.private.todayMenus(current.userId, current.sessionId);
      await queryClient.cancelQueries({ queryKey: todayKey });
      if (!isSameTokenFamily(expectedPair, readLatestTokenPair())) return;
      queryClient.setQueriesData<TodayResponse>({ queryKey: todayKey }, (data) => data && ({
        ...data, hanbis: data.hanbis.map((hanbi) => hanbi.id === hanbiId ? { ...hanbi, isLiked } : hanbi),
      }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.private.hanbiLikes(current.userId, current.sessionId) }),
        queryClient.invalidateQueries({ queryKey: todayKey }),
      ]);
    },
  });
  const pendingIds = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: (entry) => (entry.state.variables as LikeChange).hanbiId,
  });

  function toggle(hanbiId: string, isLiked: boolean) {
    if (!pair || !family || queryClient.isMutating({
      mutationKey, exact: true, predicate: (entry) => (entry.state.variables as LikeChange).hanbiId === hanbiId,
    })) return;
    mutation.mutate({ hanbiId, isLiked: !isLiked, expectedPair: pair });
  }

  return {
    toggle,
    pendingIds,
    error: mutation.isError && isSameTokenFamily(mutation.variables?.expectedPair, pair) ? mutation.error : null,
  };
}
