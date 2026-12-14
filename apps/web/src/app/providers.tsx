'use client';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { LinkProvider } from '@astryxdesign/core/Link';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthSessionBoundary } from '../components/auth-session-boundary';

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (typeof window === 'undefined') return new QueryClient();
  browserQueryClient ??= new QueryClient();
  return browserQueryClient;
}

// 이력 링크를 미리 읽을 때 OG가 생성되지 않도록 실제 탐색 때만 요청한다.
function NavigationLink(props: ComponentProps<typeof Link>) { return <Link {...props} prefetch={false} />; }

export function Providers({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={getQueryClient()}><AuthSessionBoundary><Theme theme={neutralTheme}><LinkProvider component={NavigationLink}>{children}</LinkProvider></Theme></AuthSessionBoundary></QueryClientProvider>;
}
