'use client';

import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import type { DailyMenuDto } from '../dto/menu';
import { formatDate } from '../lib/date';

export function MenuEntry({ menu, name, isDetail = false }: { menu: DailyMenuDto; name: string; isDetail?: boolean }) {
  const url = `/hanbis/${menu.hanbiId}/menus/${menu.mealDate}`;
  return <VStack as="article" gap={4}>
    <HStack gap={3} hAlign="between" wrap="wrap">
      <Heading level={2}>{formatDate(menu.mealDate)}</Heading>
      <Link href={menu.sourceUrl} target="_blank" rel="noopener noreferrer">원문 보기</Link>
    </HStack>
    <VStack as="ul" gap={2}>
      {menu.items.map((item, index) => <VStack as="li" key={`${index}-${item}`}><Text>{item}</Text></VStack>)}
    </VStack>
    {!!menu.photoUrls.length && <VStack gap={3}>
      <Heading level={3}>오늘의 음식 사진</Heading>
      <Grid columns={{ minWidth: 250, max: 2 }} gap={4}>
        {menu.photoUrls.map((url, index) => <Link key={`${index}-${url}`} href={url} target="_blank" rel="noopener noreferrer"
          aria-label={`${name} 음식 사진 ${index + 1} 크게 보기`}>
          <img src={url} alt={`${name} ${menu.mealDate} 음식 사진 ${index + 1}`} loading="lazy"
            style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 'var(--radius-inner)' }} />
        </Link>)}
      </Grid>
    </VStack>}
    {!isDetail && <Link href={url}>이 날짜 식단 상세 · 공유</Link>}
  </VStack>;
}
