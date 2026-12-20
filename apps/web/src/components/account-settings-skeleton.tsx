'use client';

import Skeleton from 'react-loading-skeleton';
import { VStack } from '@astryxdesign/core/VStack';
import { layout } from '../design-system/tokens';

export function AccountSettingsSkeleton({ formFields }: { formFields: number }) {
  return <VStack gap={6} padding={4} width="100%" maxWidth={layout.formWidth} role="status" aria-label="계정 정보를 불러오는 중입니다.">
    <VStack gap={2}>
      <Skeleton width="11rem" />
      <Skeleton width="min(100%, 12rem)" height="var(--text-heading-1-leading)" />
      <Skeleton width="9rem" />
      <Skeleton width="min(100%, 15rem)" />
    </VStack>
    <VStack gap={3}>
      {Array.from({ length: formFields }, (_, index) => <VStack key={index} gap={1}>
        <Skeleton width="7rem" />
        <Skeleton height="2.5rem" borderRadius="var(--radius-element)" />
      </VStack>)}
      <Skeleton width="8rem" height="2.5rem" borderRadius="var(--radius-element)" />
    </VStack>
  </VStack>;
}
