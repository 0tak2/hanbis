'use client';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { LinkProvider } from '@astryxdesign/core/Link';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

// Daily OG generation should start on navigation, not history-link prefetch.
function NavigationLink(props: ComponentProps<typeof Link>) { return <Link {...props} prefetch={false} />; }

export function Providers({ children }: { children: React.ReactNode }) {
  return <Theme theme={neutralTheme}><LinkProvider component={NavigationLink}>{children}</LinkProvider></Theme>;
}
