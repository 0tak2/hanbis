'use client';

import type { HanbiToday } from '@hanbis/contracts/hanbi';
import type { ReactNode } from 'react';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

export function HanbiMenuCard({ hanbi, action, headingLevel = 2 }: { hanbi: HanbiToday; action?: ReactNode; headingLevel?: 2 | 3 }) {
  const { menu } = hanbi;
  return <ClickableCard href={`/hanbis/${hanbi.id}`} label={`${hanbi.name} 식단 이력 보기`} padding={4}>
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center" gap={2}>
        <Heading level={headingLevel}>{hanbi.name}</Heading>
        {action}
      </HStack>
      {hanbi.isClosed && <Text color="secondary">폐업한 매장</Text>}
      {hanbi.address && <Text color="secondary">{hanbi.address}</Text>}
      {menu ? <VStack gap={2}>
        {menu.items.slice(0, 6).map((item, index) => <Text key={`${index}-${item}`}>{item}</Text>)}
        {menu.items.length > 6 && <Text color="secondary">외 {menu.items.length - 6}가지</Text>}
        {menu.photoUrls[0] && <img src={menu.photoUrls[0]} alt={`${hanbi.name} ${menu.mealDate} 음식 사진`} loading="lazy"
          style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 'var(--radius-inner)' }} />}
      </VStack> : <VStack gap={2} paddingBlock={10}>
        <Text weight="medium">오늘 식단 미등록</Text>
        <Text color="secondary">이전 식단은 매장을 눌러 확인할 수 있어요.</Text>
      </VStack>}
      <Text weight="medium">날짜별 식단 보기</Text>
    </VStack>
  </ClickableCard>;
}
