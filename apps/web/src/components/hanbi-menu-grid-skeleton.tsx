'use client';

import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { layout } from '../design-system/tokens';
import { HanbiMenuCardSkeleton } from './hanbi-menu-card-skeleton';

export function HanbiMenuGridSkeleton({ count = 4, label = '매장 식단을 불러오는 중입니다.' }: { count?: number; label?: string }) {
  return <VStack role="status" aria-label={label}>
    <Grid columns={{ minWidth: layout.storeCardMinWidth, max: layout.storeColumns }} gap={4} align="start">
      {Array.from({ length: count }, (_, index) => <HanbiMenuCardSkeleton key={index} />)}
    </Grid>
  </VStack>;
}
