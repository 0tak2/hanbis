'use client';

import Skeleton from 'react-loading-skeleton';
import { VStack } from '@astryxdesign/core/VStack';
import { HanbiMenuGridSkeleton } from './hanbi-menu-grid-skeleton';

export function AccountOverviewSkeleton({ settings = false }: { settings?: boolean }) {
  return <VStack gap={6} padding={6} width="100%" role="status" aria-label="계정 정보를 불러오는 중입니다.">
    <VStack gap={2}>
      {settings && <Skeleton width="11rem" />}
      <Skeleton width="min(100%, 12rem)" height="var(--text-heading-1-leading)" />
      <Skeleton width="9rem" />
      <Skeleton width="min(100%, 15rem)" />
    </VStack>
    {settings ? <Skeleton count={3} width="12rem" /> : <>
      <Skeleton width="5rem" />
      <VStack gap={4}>
        <Skeleton width="12rem" height="var(--text-heading-2-leading)" />
        <HanbiMenuGridSkeleton count={3} />
      </VStack>
    </>}
  </VStack>;
}
