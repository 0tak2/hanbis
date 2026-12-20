'use client';

import type { HanbiToday } from '@hanbis/contracts/hanbi';
import type { ReactNode } from 'react';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { ArrowRight } from 'lucide-react';
import { VStack } from '@astryxdesign/core/VStack';

export function HanbiMenuCard({ hanbi, action, headingLevel = 2 }: { hanbi: HanbiToday; action?: ReactNode; headingLevel?: 2 | 3 }) {
  const { menu } = hanbi;
  return <ClickableCard href={`/hanbis/${hanbi.id}`} label={`${hanbi.name} 식단 이력 보기`} padding={4} width="100%"
    variant={menu && !hanbi.isClosed ? 'green' : 'gray'}>
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="start" gap={2}>
        <VStack gap={1}>
          <Heading level={3} accessibilityLevel={headingLevel} weight="bold">{hanbi.name}</Heading>
          {hanbi.address && <Text type="supporting" color="secondary">{hanbi.address}</Text>}
        </VStack>
        {action}
      </HStack>
      {hanbi.isClosed && <Text color="secondary" weight="bold">폐업한 매장</Text>}
      {menu ? <VStack gap={3}>
        <Grid columns={{ minWidth: 110, max: 2 }} gap={2} role="list">
          {menu.items.map((item, index) => <VStack key={`${index}-${item}`} role="listitem"><Text>{item}</Text></VStack>)}
        </Grid>
        {menu.photoUrls[0] && <img src={menu.photoUrls[0]} alt={`${hanbi.name} ${menu.mealDate} 음식 사진`} loading="lazy"
          style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 'var(--radius-inner)' }} />}
      </VStack> : <VStack gap={2} paddingBlock={4}>
        <Text weight="medium">오늘 식단 미등록</Text>
        <Text color="secondary" type="supporting">이전 식단을 확인할 수 있어요.</Text>
      </VStack>}
      <HStack hAlign="between" vAlign="center">
        <Text type="supporting" color="secondary">날짜별 식단 보기</Text>
        <Icon icon={ArrowRight} color="yellow" />
      </HStack>
    </VStack>
  </ClickableCard>;
}
