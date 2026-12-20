'use client';

import Skeleton from 'react-loading-skeleton';
import { Card } from '@astryxdesign/core/Card';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { layout } from '../design-system/tokens';

export function StoreGridSkeleton({ count = 4, label = '매장 식단을 불러오는 중입니다.' }: { count?: number; label?: string }) {
  return <VStack role="status" aria-label={label}>
    <Grid columns={{ minWidth: layout.storeCardMinWidth, max: layout.storeColumns }} gap={4} align="start">
      {Array.from({ length: count }, (_, index) => <Card key={index} padding={4} width="100%">
        <VStack gap={4}>
          <HStack hAlign="between" vAlign="start" gap={2}>
            <VStack width="75%" gap={1}>
              <Skeleton width="80%" height="var(--text-heading-3-leading)" />
              <Skeleton width="100%" />
            </VStack>
            <Skeleton circle width="2rem" height="2rem" />
          </HStack>
          <Grid columns={2} gap={2}>
            <Skeleton count={3} />
            <Skeleton count={3} />
          </Grid>
          <Skeleton height="8rem" borderRadius="var(--radius-inner)" />
          <Skeleton width="55%" />
        </VStack>
      </Card>)}
    </Grid>
  </VStack>;
}

export function HomeSkeleton() {
  return <VStack gap={8}>
    <VStack gap={2}>
      <Skeleton width="8rem" />
      <Skeleton width="min(100%, 18rem)" height="var(--text-display-1-leading)" />
    </VStack>
    <StoreGridSkeleton />
  </VStack>;
}

export function MenuEntrySkeleton() {
  return <VStack gap={4} role="status" aria-label="식단을 불러오는 중입니다.">
    <Skeleton width="min(100%, 13rem)" height="var(--text-heading-2-leading)" />
    <Card padding={4}>
      <Grid columns={{ minWidth: 145, max: 3 }} gap={3}>
        {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} count={3} />)}
      </Grid>
    </Card>
    <Grid columns={{ minWidth: 250, max: 2 }} gap={4}>
      <Skeleton height="12rem" borderRadius="var(--radius-inner)" />
      <Skeleton height="12rem" borderRadius="var(--radius-inner)" />
    </Grid>
    <Skeleton width="10rem" />
  </VStack>;
}

export function StorePageSkeleton({ isDetail = false }: { isDetail?: boolean }) {
  return <VStack gap={6}>
    <VStack gap={3}>
      <Skeleton width="8rem" />
      <Skeleton width="min(100%, 18rem)" height="var(--text-heading-1-leading)" />
      {!isDetail && <Skeleton count={3} width="min(100%, 20rem)" />}
    </VStack>
    <MenuEntrySkeleton />
    {isDetail && <VStack gap={3}>
      <Skeleton width="8rem" height="var(--text-heading-2-leading)" />
      <Skeleton count={3} width="min(100%, 20rem)" />
    </VStack>}
  </VStack>;
}

export function AccountSkeleton({ settings = false, formFields }: { settings?: boolean; formFields?: number }) {
  return <VStack gap={6} padding={formFields === undefined ? 6 : 4} width="100%"
    maxWidth={formFields === undefined ? undefined : layout.formWidth} role="status" aria-label="계정 정보를 불러오는 중입니다.">
    <VStack gap={2}>
      {(settings || formFields !== undefined) && <Skeleton width="11rem" />}
      <Skeleton width="min(100%, 12rem)" height="var(--text-heading-1-leading)" />
      <Skeleton width="9rem" />
      <Skeleton width="min(100%, 15rem)" />
    </VStack>
    {formFields !== undefined ? <VStack gap={3}>
      {Array.from({ length: formFields }, (_, index) => <VStack key={index} gap={1}>
        <Skeleton width="7rem" />
        <Skeleton height="2.5rem" borderRadius="var(--radius-element)" />
      </VStack>)}
      <Skeleton width="8rem" height="2.5rem" borderRadius="var(--radius-element)" />
    </VStack> : settings ? <Skeleton count={3} width="12rem" /> : <>
      <Skeleton width="5rem" />
      <VStack gap={4}>
        <Skeleton width="12rem" height="var(--text-heading-2-leading)" />
        <StoreGridSkeleton count={3} />
      </VStack>
    </>}
  </VStack>;
}
