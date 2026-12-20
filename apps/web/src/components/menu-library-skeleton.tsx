'use client';

import Skeleton from 'react-loading-skeleton';
import { VStack } from '@astryxdesign/core/VStack';
import { HanbiMenuGridSkeleton } from './hanbi-menu-grid-skeleton';

export function MenuLibrarySkeleton() {
  return <VStack gap={8}>
    <VStack gap={2}>
      <Skeleton width="8rem" />
      <Skeleton width="min(100%, 18rem)" height="var(--text-display-1-leading)" />
    </VStack>
    <HanbiMenuGridSkeleton />
  </VStack>;
}
