'use client';

import Skeleton from 'react-loading-skeleton';
import { Card } from '@astryxdesign/core/Card';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';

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
