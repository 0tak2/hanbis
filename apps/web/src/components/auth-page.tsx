import type { ReactNode } from 'react';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Brand } from './shared';

export function AuthPage({ children }: { children: ReactNode }) {
  return <Layout height="auto" contentWidth={960}
    header={<LayoutHeader hasDivider padding={4}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={4}>{children}</LayoutContent>}
  />;
}
