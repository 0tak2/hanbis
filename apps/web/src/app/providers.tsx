'use client';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { LinkProvider } from '@astryxdesign/core/Link';
import { hanbisTheme } from '../design-system/hanbis';
import { SkeletonTheme } from 'react-loading-skeleton';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getAuthSessionSnapshot, getTokenFamily, subscribeAuthSession } from '../lib/auth-session';
import { queryKeys } from '../lib/query-keys';

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (typeof window === 'undefined') return new QueryClient();
  if (!browserQueryClient) {
    const client = new QueryClient();
    let previousFamily = getTokenFamily(getAuthSessionSnapshot());
    subscribeAuthSession(() => {
      const family = getTokenFamily(getAuthSessionSnapshot());
      if (previousFamily && (previousFamily.userId !== family?.userId || previousFamily.sessionId !== family?.sessionId)) {
        const queryKey = queryKeys.private.user(previousFamily.userId, previousFamily.sessionId);
        void client.cancelQueries({ queryKey });
        client.removeQueries({ queryKey });
      }
      previousFamily = family;
    });
    browserQueryClient = client;
  }
  return browserQueryClient;
}

// 이력 링크를 미리 읽을 때 OG가 생성되지 않도록 실제 탐색 때만 요청한다.
function NavigationLink(props: ComponentProps<typeof Link>) { return <Link {...props} prefetch={false} />; }

export function Providers({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={getQueryClient()}><Theme theme={hanbisTheme}><LinkProvider component={NavigationLink}><SkeletonTheme baseColor="var(--color-border)" highlightColor="var(--color-background-muted)">{children}</SkeletonTheme></LinkProvider></Theme></QueryClientProvider>;
}
