'use client';

import Skeleton from 'react-loading-skeleton';
import { VStack } from '@astryxdesign/core/VStack';
import { MenuEntrySkeleton } from './menu-entry-skeleton';

export function MenuDetailSkeleton() {
  return <VStack gap={6}>
    <VStack gap={3}>
      <Skeleton width="8rem" />
      <Skeleton width="min(100%, 18rem)" height="var(--text-heading-1-leading)" />
      <Skeleton count={3} width="min(100%, 20rem)" />
    </VStack>
    <MenuEntrySkeleton />
  </VStack>;
}
