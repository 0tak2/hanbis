import type { ReactNode } from 'react';
import { SiteLayout } from './site-layout';

export function AuthPage({ children }: { children: ReactNode }) {
  return <SiteLayout reading>{children}</SiteLayout>;
}
