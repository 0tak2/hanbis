'use client';

import Skeleton from 'react-loading-skeleton';
import { Card } from '@astryxdesign/core/Card';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';

export function HanbiMenuCardSkeleton() {
  return <Card padding={4} width="100%">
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
  </Card>;
}
