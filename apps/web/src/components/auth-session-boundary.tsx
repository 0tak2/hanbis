'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAuthSessionSnapshot, getTokenFamily, hydrateAuthSession, subscribeAuthSession } from '../lib/auth-session';
import { queryKeys } from '../lib/query-keys';

export function AuthSessionBoundary({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const pair = useSyncExternalStore(subscribeAuthSession, getAuthSessionSnapshot, () => null);
  const family = getTokenFamily(pair);
  const familyKey = family ? `${family.userId}:${family.sessionId}` : null;
  const previousFamily = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    hydrateAuthSession();
  }, []);

  useEffect(() => {
    const previous = previousFamily.current;
    if (previous && previous !== familyKey) {
      const separator = previous.indexOf(':');
      const oldQueryKey = queryKeys.private.user(previous.slice(0, separator), previous.slice(separator + 1));
      void queryClient.cancelQueries({ queryKey: oldQueryKey });
      queryClient.removeQueries({ queryKey: oldQueryKey });
    }
    previousFamily.current = familyKey;
  }, [queryClient, familyKey]);

  return children;
}
