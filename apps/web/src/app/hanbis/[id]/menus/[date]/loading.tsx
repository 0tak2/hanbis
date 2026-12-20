'use client';

import Skeleton from 'react-loading-skeleton';
import { VStack } from '@astryxdesign/core/VStack';
import { MenuEntrySkeleton } from '../../../../../components/menu-entry-skeleton';
import { SiteLayout } from '../../../../../components/site-layout';

export default function Loading() {
  return <SiteLayout reading>
    <VStack gap={6}>
      <VStack gap={3}>
        <Skeleton width="8rem" />
        <Skeleton width="min(100%, 18rem)" height="var(--text-heading-1-leading)" />
      </VStack>
      <MenuEntrySkeleton />
      <VStack gap={3}>
        <Skeleton width="8rem" height="var(--text-heading-2-leading)" />
        <Skeleton count={3} width="min(100%, 20rem)" />
      </VStack>
    </VStack>
  </SiteLayout>;
}
