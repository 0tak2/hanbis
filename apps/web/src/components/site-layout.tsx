import type { ReactNode } from 'react';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { VStack } from '@astryxdesign/core/VStack';
import { layout } from '../design-system/tokens';
import { Brand } from './shared';

export function SiteLayout({ children, reading = false }: { children: ReactNode; reading?: boolean }) {
  return <Layout height="auto" contentWidth={layout.pageWidth}
    header={<LayoutHeader hasDivider padding={4}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={5}>
      <VStack hAlign="center" paddingBlock={3}>
        <VStack width="100%" maxWidth={reading ? layout.readingWidth : undefined}>{children}</VStack>
      </VStack>
    </LayoutContent>}
  />;
}
